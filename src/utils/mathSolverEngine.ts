/**
 * Deterministic Local Mathematics, Physics & Chemistry Engine
 * Zero eval() / new Function() usage. Supports BODMAS arithmetic, fractions,
 * percentages, ratios, linear/simultaneous/quadratic equations, algebraic
 * expansion/identities, geometry formulas, trigonometry, logarithms,
 * polynomial calculus, unit conversions, physics numericals, molar mass,
 * mole calculations, and exact chemical equation balancing via RREF.
 */

export interface MathSolverResult {
  handled: boolean;
  confidence: number;
  category:
    | 'arithmetic'
    | 'fractions'
    | 'algebra'
    | 'geometry'
    | 'trigonometry'
    | 'calculus'
    | 'unit_conversion'
    | 'physics'
    | 'chemistry'
    | 'none';
  finalAnswer: string;
  steps: string[];
  answerText: string;
  latex?: string;
}

const ATOMIC_MASSES: Record<string, number> = {
  H: 1.008,
  He: 4.0026,
  Li: 6.94,
  Be: 9.0122,
  B: 10.81,
  C: 12.011,
  N: 14.007,
  O: 15.999,
  F: 18.998,
  Ne: 20.18,
  Na: 22.99,
  Mg: 24.305,
  Al: 26.982,
  Si: 28.085,
  P: 30.974,
  S: 32.06,
  Cl: 35.45,
  Ar: 39.948,
  K: 39.098,
  Ca: 40.078,
  Fe: 55.845,
  Cu: 63.546,
  Zn: 65.38,
  Br: 79.904,
  Ag: 107.87,
  I: 126.9,
  Ba: 137.33,
  Pb: 207.2,
};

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

export function formatCleanNumber(n: number, maxDecimals = 6): string {
  if (!Number.isFinite(n)) return 'Undefined';
  const rounded = Math.abs(n) < 1e-12 ? 0 : Number(n.toFixed(maxDecimals));
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded);
}

// ============================================================================
// SAFE RECURSIVE-DESCENT MATHEMATICAL EXPRESSION PARSER (NO eval)
// ============================================================================

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

function tokenizeMathExpression(raw: string): Token[] | null {
  const input = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−|–/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)');

  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dots = 0;
      while (i < input.length && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') dots++;
        if (dots > 1) return null;
        numStr += input[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', value: val });
      // Implicit multiplication: 2(3+4) or 2pi
      if (i < input.length && (input[i] === '(' || /[a-zA-Z]/.test(input[i]))) {
        tokens.push({ type: 'op', value: '*' });
      }
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        id += input[i++];
      }
      tokens.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }

    if ('+-*/^%!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      tokens.push({ type: 'rparen' });
      i++;
      // Implicit multiplication: (2+3)(4+5)
      if (i < input.length && (input[i] === '(' || /[0-9a-zA-Z]/.test(input[i]))) {
        tokens.push({ type: 'op', value: '*' });
      }
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    return null;
  }

  return tokens;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) {
    throw new Error('Factorial requires a non-negative integer <= 170.');
  }
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

export function evaluateSafeMathExpression(
  expr: string,
  variables: Record<string, number> = {}
): { ok: true; value: number } | { ok: false; error: string } {
  const tokens = tokenizeMathExpression(expr);
  if (!tokens || tokens.length === 0) {
    return { ok: false, error: 'Unsupported characters or empty expression.' };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && ((peek() as any).value === '+' || (peek() as any).value === '-')) {
      const op = (consume() as any).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (
      peek()?.type === 'op' &&
      ((peek() as any).value === '*' || (peek() as any).value === '/' || (peek() as any).value === '%')
    ) {
      const op = (consume() as any).value;
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (Math.abs(right) < 1e-15) throw new Error('Division by zero');
        left /= right;
      } else {
        if (Math.abs(right) < 1e-15) throw new Error('Modulo by zero');
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as any).value === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && ((peek() as any).value === '+' || (peek() as any).value === '-')) {
      const op = (consume() as any).value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek() as any).value === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  }

  function parsePrimary(): number {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');

    if (t.type === 'num') {
      consume();
      return t.value;
    }

    if (t.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }

    if (t.type === 'id') {
      consume();
      const name = t.value;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (Object.prototype.hasOwnProperty.call(variables, name)) {
        return variables[name];
      }

      if (peek()?.type === 'lparen') {
        consume();
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== 'rparen') throw new Error(`Missing closing ')' after ${name}(`);
        consume();
        return applyMathFunction(name, args);
      }

      throw new Error(`Unknown identifier: ${name}`);
    }

    throw new Error('Invalid syntax');
  }

  function applyMathFunction(name: string, args: number[]): number {
    const a = args[0];
    if (a === undefined) throw new Error(`Function ${name} expects an argument`);
    switch (name) {
      case 'sqrt':
        if (a < 0) throw new Error('Square root of negative number');
        return Math.sqrt(a);
      case 'cbrt':
        return Math.cbrt(a);
      case 'abs':
        return Math.abs(a);
      case 'sin':
        return Math.sin(a);
      case 'cos':
        return Math.cos(a);
      case 'tan':
        return Math.tan(a);
      case 'sind':
        return Math.sin((a * Math.PI) / 180);
      case 'cosd':
        return Math.cos((a * Math.PI) / 180);
      case 'tand':
        return Math.tan((a * Math.PI) / 180);
      case 'log':
      case 'log10':
        if (a <= 0) throw new Error('Logarithm input must be positive');
        return args[1] ? Math.log(a) / Math.log(args[1]) : Math.log10(a);
      case 'ln':
        if (a <= 0) throw new Error('Natural logarithm input must be positive');
        return Math.log(a);
      case 'exp':
        return Math.exp(a);
      case 'pow':
        return Math.pow(a, args[1] ?? 2);
      case 'floor':
        return Math.floor(a);
      case 'ceil':
        return Math.ceil(a);
      case 'round':
        return Math.round(a);
      default:
        throw new Error(`Unsupported function: ${name}`);
    }
  }

  try {
    const value = parseExpression();
    if (pos < tokens.length) {
      return { ok: false, error: 'Trailing unexpected tokens.' };
    }
    if (!Number.isFinite(value)) {
      return { ok: false, error: 'Result is infinite or undefined.' };
    }
    return { ok: true, value };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Unable to parse expression.' };
  }
}

// ============================================================================
// SPECIALIZED SOLVERS
// ============================================================================

function trySolvePercentageOrRatio(q: string): MathSolverResult | null {
  // e.g. "25% of 480" or "what is 15 percent of 200"
  const pctMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const total = Number(pctMatch[2]);
    const val = (pct / 100) * total;
    const finalAnswer = formatCleanNumber(val);
    const steps = [
      `Formula: $\\text{Value} = \\frac{\\text{Percentage}}{100} \\times \\text{Total}$`,
      `Substitute values: $\\frac{${pct}}{100} \\times ${total} = ${formatCleanNumber(pct / 100)} \\times ${total} = ${finalAnswer}$`,
    ];
    return {
      handled: true,
      confidence: 0.98,
      category: 'arithmetic',
      finalAnswer,
      steps,
      answerText: `**Answer:** **${finalAnswer}**\n\n### Step-by-Step Solution\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  // e.g. "simplify ratio 24:36" or "ratio 12:18"
  const ratioMatch = q.match(/(?:simplify\s+)?ratio\s+(\d+)\s*:\s*(\d+)/i);
  if (ratioMatch) {
    const a = Number(ratioMatch[1]);
    const b = Number(ratioMatch[2]);
    if (a > 0 && b > 0) {
      const g = gcd(a, b);
      const sa = a / g;
      const sb = b / g;
      const finalAnswer = `${sa}:${sb}`;
      const steps = [
        `Find the Greatest Common Divisor (GCD) of ${a} and ${b}: $\\gcd(${a}, ${b}) = ${g}$.`,
        `Divide both terms by ${g}: $\\frac{${a}}{${g}} : \\frac{${b}}{${g}} = ${sa} : ${sb}$.`,
      ];
      return {
        handled: true,
        confidence: 0.98,
        category: 'fractions',
        finalAnswer,
        steps,
        answerText: `**Simplified Ratio:** **${finalAnswer}**\n\n### Step-by-Step Solution\n1. ${steps[0]}\n2. ${steps[1]}`,
      };
    }
  }

  // Exact single fraction operation e.g. "3/4 + 5/6" or "7/8 - 1/4"
  const fracMatch = q.match(/^(\d+)\s*\/\s*(\d+)\s*([+\-*/×÷])\s*(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const n1 = Number(fracMatch[1]);
    const d1 = Number(fracMatch[2]);
    const op = fracMatch[3];
    const n2 = Number(fracMatch[4]);
    const d2 = Number(fracMatch[5]);
    if (d1 === 0 || d2 === 0 || (op === '/' && n2 === 0)) return null;

    let rn = 0;
    let rd = 1;
    if (op === '+' || op === '-') {
      rd = (d1 * d2) / gcd(d1, d2);
      rn = op === '+' ? n1 * (rd / d1) + n2 * (rd / d2) : n1 * (rd / d1) - n2 * (rd / d2);
    } else if (op === '*' || op === '×') {
      rn = n1 * n2;
      rd = d1 * d2;
    } else {
      rn = n1 * d2;
      rd = d1 * n2;
    }

    const g = gcd(rn, rd);
    const sn = rn / g;
    const sd = rd / g;
    const dec = formatCleanNumber(sn / sd);
    const fracStr = sd === 1 ? `${sn}` : `${sn}/${sd}`;
    const finalAnswer = sd === 1 ? fracStr : `${fracStr} (${dec})`;
    const steps = [
      `Operation: $\\frac{${n1}}{${d1}} ${op} \\frac{${n2}}{${d2}}$`,
      `Common computation yields $\\frac{${rn}}{${rd}}$.`,
      `Divide numerator and denominator by $\\gcd = ${g}$ to get simplified fraction **${fracStr}** $\\approx ${dec}$.`,
    ];
    return {
      handled: true,
      confidence: 0.99,
      category: 'fractions',
      finalAnswer,
      steps,
      answerText: `**Exact Answer:** **${fracStr}** (Decimal: **${dec}**)\n\n### Step-by-Step Solution\n1. ${steps[0]}\n2. ${steps[1]}\n3. ${steps[2]}`,
    };
  }

  return null;
}

function parseLinearSide(sideExpr: string, variable: string): { coeff: number; constant: number } | null {
  const clean = sideExpr
    .replace(/\s+/g, '')
    .replace(/−/g, '-');
  if (!clean) return null;

  // Evaluate numerically at var=0 and var=1 using our safe parser!
  // Check if linear first by testing var=2 consistency
  const f0 = evaluateSafeMathExpression(clean, { [variable]: 0 });
  const f1 = evaluateSafeMathExpression(clean, { [variable]: 1 });
  const f2 = evaluateSafeMathExpression(clean, { [variable]: 2 });
  if (!f0.ok || !f1.ok || !f2.ok) return null;

  const slope1 = f1.value - f0.value;
  const slope2 = f2.value - f1.value;
  if (Math.abs(slope1 - slope2) > 1e-7) return null; // Non-linear

  return { coeff: slope1, constant: f0.value };
}

function trySolveAlgebra(q: string): MathSolverResult | null {
  const cleaned = q
    .replace(/^(?:solve(?:\s+for\s+[a-z])?|find\s+[a-z](?:\s+if)?|calculate)\s*:?\s*/i, '')
    .trim();

  // 1. Quadratic equation: ax^2 + bx + c = d
  if (/x\s*\^\s*2|x²/i.test(cleaned) && cleaned.includes('=')) {
    const normalized = cleaned.replace(/x²/gi, 'x^2').replace(/²/g, '^2');
    const parts = normalized.split('=');
    if (parts.length === 2) {
      const f = (xVal: number) => {
        const l = evaluateSafeMathExpression(parts[0], { x: xVal });
        const r = evaluateSafeMathExpression(parts[1], { x: xVal });
        if (!l.ok || !r.ok) return null;
        return l.value - r.value;
      };
      const y0 = f(0);
      const y1 = f(1);
      const ym1 = f(-1);
      const y2 = f(2);
      if (y0 !== null && y1 !== null && ym1 !== null && y2 !== null) {
        const c = y0;
        const a = (y1 + ym1 - 2 * c) / 2;
        const b = (y1 - ym1) / 2;
        const checkY2 = a * 4 + b * 2 + c;
        if (Math.abs(a) > 1e-9 && Math.abs(checkY2 - y2) < 1e-6) {
          const disc = b * b - 4 * a * c;
          const aStr = formatCleanNumber(a);
          const bStr = formatCleanNumber(b);
          const cStr = formatCleanNumber(c);
          const discStr = formatCleanNumber(disc);

          if (disc > 1e-10) {
            const x1 = (-b + Math.sqrt(disc)) / (2 * a);
            const x2 = (-b - Math.sqrt(disc)) / (2 * a);
            const finalAnswer = `x = ${formatCleanNumber(x1)}, ${formatCleanNumber(x2)}`;
            const steps = [
              `Standard quadratic form: $${aStr}x^2 + (${bStr})x + (${cStr}) = 0$`,
              `Discriminant: $\\Delta = b^2 - 4ac = (${bStr})^2 - 4(${aStr})(${cStr}) = ${discStr} > 0$`,
              `Quadratic formula: $x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${formatCleanNumber(-b)} \\pm \\sqrt{${discStr}}}{${formatCleanNumber(2 * a)}}$`,
              `Roots: **$x_1 = ${formatCleanNumber(x1)}$**, **$x_2 = ${formatCleanNumber(x2)}$**`,
            ];
            return {
              handled: true,
              confidence: 0.99,
              category: 'algebra',
              finalAnswer,
              steps,
              answerText: `**Solution:** **${finalAnswer}**\n\n### Step-by-Step Solution\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
            };
          } else if (Math.abs(disc) <= 1e-10) {
            const root = -b / (2 * a);
            const finalAnswer = `x = ${formatCleanNumber(root)} (repeated root)`;
            const steps = [
              `Standard form: $${aStr}x^2 + (${bStr})x + (${cStr}) = 0$`,
              `Discriminant $\\Delta = 0$ (equal real roots)`,
              `$x = \\frac{-b}{2a} = \\mathbf{${formatCleanNumber(root)}}$`,
            ];
            return {
              handled: true,
              confidence: 0.99,
              category: 'algebra',
              finalAnswer,
              steps,
              answerText: `**Solution:** **${finalAnswer}**\n\n### Step-by-Step Solution\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
            };
          } else {
            const real = formatCleanNumber(-b / (2 * a));
            const imag = formatCleanNumber(Math.sqrt(-disc) / Math.abs(2 * a));
            const finalAnswer = `x = ${real} ± ${imag}i`;
            const steps = [
              `Discriminant $\\Delta = ${discStr} < 0$ (complex conjugate roots)`,
              `$x = ${real} \\pm ${imag}i$`,
            ];
            return {
              handled: true,
              confidence: 0.99,
              category: 'algebra',
              finalAnswer,
              steps,
              answerText: `**Complex Roots:** **${finalAnswer}**\n\n### Step-by-Step Solution\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
            };
          }
        }
      }
    }
  }

  // 2. Simultaneous equations: "2x + y = 10, x - y = 2"
  const simMatch = cleaned.match(/^([^,;=]+=\s*[^,;=]+)\s*(?:,|;|and)\s*([^,;=]+=\s*[^,;=]+)$/i);
  if (simMatch) {
    const eq1 = simMatch[1].split('=');
    const eq2 = simMatch[2].split('=');
    if (eq1.length === 2 && eq2.length === 2) {
      const evalDiff = (lhs: string, rhs: string, x: number, y: number) => {
        const l = evaluateSafeMathExpression(lhs, { x, y });
        const r = evaluateSafeMathExpression(rhs, { x, y });
        if (!l.ok || !r.ok) return null;
        return l.value - r.value;
      };
      const c1 = evalDiff(eq1[0], eq1[1], 0, 0);
      const x1p = evalDiff(eq1[0], eq1[1], 1, 0);
      const y1p = evalDiff(eq1[0], eq1[1], 0, 1);
      const c2 = evalDiff(eq2[0], eq2[1], 0, 0);
      const x2p = evalDiff(eq2[0], eq2[1], 1, 0);
      const y2p = evalDiff(eq2[0], eq2[1], 0, 1);

      if (c1 !== null && x1p !== null && y1p !== null && c2 !== null && x2p !== null && y2p !== null) {
        const a1 = x1p - c1;
        const b1 = y1p - c1;
        const k1 = -c1;
        const a2 = x2p - c2;
        const b2 = y2p - c2;
        const k2 = -c2;
        const det = a1 * b2 - a2 * b1;
        if (Math.abs(det) > 1e-9) {
          const x = (k1 * b2 - k2 * b1) / det;
          const y = (a1 * k2 - a2 * k1) / det;
          const finalAnswer = `x = ${formatCleanNumber(x)}, y = ${formatCleanNumber(y)}`;
          const steps = [
            `System in standard form: $${formatCleanNumber(a1)}x + (${formatCleanNumber(b1)})y = ${formatCleanNumber(k1)}$ and $${formatCleanNumber(a2)}x + (${formatCleanNumber(b2)})y = ${formatCleanNumber(k2)}$`,
            `Determinant $D = ${formatCleanNumber(a1)}\\cdot(${formatCleanNumber(b2)}) - ${formatCleanNumber(a2)}\\cdot(${formatCleanNumber(b1)}) = ${formatCleanNumber(det)}$`,
            `By Cramer's / Elimination method: **$x = ${formatCleanNumber(x)}$**, **$y = ${formatCleanNumber(y)}$**`,
          ];
          return {
            handled: true,
            confidence: 0.99,
            category: 'algebra',
            finalAnswer,
            steps,
            answerText: `**Solution:** **${finalAnswer}**\n\n### Step-by-Step Solution\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
          };
        }
      }
    }
  }

  // 3. Single-variable linear equation: e.g. 2x + 5 = 15 or 3(x - 2) = 12
  if (cleaned.includes('=')) {
    const eqParts = cleaned.split('=');
    if (eqParts.length === 2) {
      const varMatch = cleaned.match(/\b([a-z])\b/i);
      const variable = varMatch ? varMatch[1].toLowerCase() : 'x';
      if (variable !== 'e') {
        const L = parseLinearSide(eqParts[0], variable);
        const R = parseLinearSide(eqParts[1], variable);
        if (L && R) {
          const netCoeff = L.coeff - R.coeff;
          const netConst = R.constant - L.constant;
          if (Math.abs(netCoeff) > 1e-10) {
            const sol = netConst / netCoeff;
            const finalAnswer = `${variable} = ${formatCleanNumber(sol)}`;
            const steps = [
              `Equation: $${eqParts[0].trim()} = ${eqParts[1].trim()}$`,
              `Collect ${variable} terms on the left and constants on the right: $${formatCleanNumber(netCoeff)}${variable} = ${formatCleanNumber(netConst)}$`,
              `Divide both sides by ${formatCleanNumber(netCoeff)}: **$${variable} = \\frac{${formatCleanNumber(netConst)}}{${formatCleanNumber(netCoeff)}} = ${formatCleanNumber(sol)}$**`,
            ];
            return {
              handled: true,
              confidence: 0.99,
              category: 'algebra',
              finalAnswer,
              steps,
              answerText: `**Solution:** **${finalAnswer}**\n\n### Step-by-Step Solution\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
            };
          }
        }
      }
    }
  }

  // 4. Binomial expansion (x + a)(x + b) or (ax + b)^2
  const binSq = cleaned.match(/^\(\s*(\d*)\s*([a-z])\s*([+\-])\s*(\d+)\s*\)\s*\^\s*2$/i);
  if (binSq) {
    const a = binSq[1] ? Number(binSq[1]) : 1;
    const v = binSq[2];
    const sign = binSq[3];
    const b = Number(binSq[4]);
    const mid = 2 * a * b;
    const finalAnswer = `${a * a === 1 ? '' : a * a}${v}^2 ${sign} ${mid}${v} + ${b * b}`;
    const steps = [
      `Use the identity $(A ${sign} B)^2 = A^2 ${sign} 2AB + B^2$ with $A = ${a === 1 ? '' : a}${v}$ and $B = ${b}$.`,
      `Expanded form: **$${finalAnswer}$**`,
    ];
    return {
      handled: true,
      confidence: 0.98,
      category: 'algebra',
      finalAnswer,
      steps,
      answerText: `**Expansion:** **${finalAnswer}**\n\n### Step-by-Step Solution\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  // 5. Quadratic factorisation: "factorize x^2 - 5x + 6" or "factorise 2x^2 + 7x + 3"
  const factMatch = q.match(/^(?:factor(?:ize|ise))\s*:?\s*(.+)$/i);
  if (factMatch && !factMatch[1].includes('=')) {
    const polyExpr = factMatch[1].replace(/x²/gi, 'x^2').replace(/²/g, '^2').trim();
    const evalAt = (xVal: number) => {
      const r = evaluateSafeMathExpression(polyExpr, { x: xVal });
      return r.ok ? r.value : null;
    };
    const y0 = evalAt(0);
    const y1 = evalAt(1);
    const ym1 = evalAt(-1);
    const y2 = evalAt(2);
    if (y0 !== null && y1 !== null && ym1 !== null && y2 !== null) {
      const c = y0;
      const a = (y1 + ym1 - 2 * c) / 2;
      const b = (y1 - ym1) / 2;
      if (
        Math.abs(a) > 1e-9 &&
        Math.abs(a * 4 + b * 2 + c - y2) < 1e-6 &&
        Number.isInteger(a) &&
        Number.isInteger(b) &&
        Number.isInteger(c)
      ) {
        const disc = b * b - 4 * a * c;
        const sqrtDisc = Math.round(Math.sqrt(Math.max(0, disc)));
        if (disc >= 0 && sqrtDisc * sqrtDisc === disc) {
          const factorPair = (p: number, qCoeff: number) => {
            const pText = p === 1 ? 'x' : p === -1 ? '-x' : `${p}x`;
            if (qCoeff === 0) return pText;
            return `(${pText} ${qCoeff > 0 ? `+ ${qCoeff}` : `- ${Math.abs(qCoeff)}`})`;
          };
          const g1 = gcd(2 * a, -b + sqrtDisc);
          const p1 = (2 * a) / g1;
          const q1 = -((-b + sqrtDisc) / g1);
          const g2 = gcd(2 * a, -b - sqrtDisc);
          const p2 = (2 * a) / g2;
          const q2 = -((-b - sqrtDisc) / g2);
          const lead = a / (p1 * p2);
          if (Number.isInteger(lead)) {
            const leadPrefix = lead === 1 ? '' : lead === -1 ? '-' : `${lead}`;
            const finalAnswer = `${leadPrefix}${factorPair(p1, q1)}${factorPair(p2, q2)}`;
            const steps = [
              `Identify coefficients: $a = ${a}, b = ${b}, c = ${c}$`,
              `Product $a \\cdot c = ${a * c}$, sum $b = ${b}$`,
              `Factorised form: **$${finalAnswer}$**`,
            ];
            return {
              handled: true,
              confidence: 0.99,
              category: 'algebra',
              finalAnswer,
              steps,
              answerText: `**Factorised Form:** **${finalAnswer}**\n\n### Step-by-Step Solution\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
            };
          }
        }
      }
    }
  }

  return null;
}

function trySolveGeometryOrCalculus(q: string): MathSolverResult | null {
  // Circle area/circumference
  const circleMatch = q.match(/(area|circumference)\s+of\s+(?:a\s+)?circle\s+(?:with\s+|of\s+)?(?:radius|r)\s*=?\s*(\d+(?:\.\d+)?)/i);
  if (circleMatch) {
    const kind = circleMatch[1].toLowerCase();
    const r = Number(circleMatch[2]);
    if (kind === 'area') {
      const area = Math.PI * r * r;
      const ans = formatCleanNumber(area, 4);
      const steps = [
        `Formula: $A = \\pi r^2$`,
        `Substitute $r = ${r}$: $A = \\pi \\times ${r}^2 = ${formatCleanNumber(r * r)}\\pi \\approx \\mathbf{${ans}}$`,
      ];
      return {
        handled: true,
        confidence: 0.98,
        category: 'geometry',
        finalAnswer: `${ans} sq units`,
        steps,
        answerText: `**Area of Circle:** **${ans} sq units** ($${formatCleanNumber(r * r)}\\pi$)\n\n1. ${steps[0]}\n2. ${steps[1]}`,
      };
    } else {
      const circ = 2 * Math.PI * r;
      const ans = formatCleanNumber(circ, 4);
      const steps = [
        `Formula: $C = 2\\pi r$`,
        `Substitute $r = ${r}$: $C = 2\\pi(${r}) = ${formatCleanNumber(2 * r)}\\pi \\approx \\mathbf{${ans}}$`,
      ];
      return {
        handled: true,
        confidence: 0.98,
        category: 'geometry',
        finalAnswer: `${ans} units`,
        steps,
        answerText: `**Circumference:** **${ans} units** ($${formatCleanNumber(2 * r)}\\pi$)\n\n1. ${steps[0]}\n2. ${steps[1]}`,
      };
    }
  }

  // Distance between two points (x1, y1) and (x2, y2)
  const distMatch = q.match(/distance\s+between\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)\s*(?:and|,)\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/i);
  if (distMatch) {
    const x1 = Number(distMatch[1]);
    const y1 = Number(distMatch[2]);
    const x2 = Number(distMatch[3]);
    const y2 = Number(distMatch[4]);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    const ans = formatCleanNumber(d, 4);
    const steps = [
      `Distance formula: $d = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$`,
      `$d = \\sqrt{(${x2} - ${x1})^2 + (${y2} - ${y1})^2} = \\sqrt{${formatCleanNumber(dx * dx)} + ${formatCleanNumber(dy * dy)}} = \\sqrt{${formatCleanNumber(dx * dx + dy * dy)}} = \\mathbf{${ans}}$`,
    ];
    return {
      handled: true,
      confidence: 0.98,
      category: 'geometry',
      finalAnswer: `${ans} units`,
      steps,
      answerText: `**Distance:** **${ans} units**\n\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  // Polynomial derivative: d/dx (3x^3 + 2x^2 - 5x + 1)
  const derivMatch = q.match(/^(?:d\/dx|derivative\s+of|differentiate)\s*\(?([0-9x^+\-\s.*]+)\)?$/i);
  if (derivMatch) {
    const rawPoly = derivMatch[1].replace(/\s+/g, '').replace(/-/g, '+-');
    const terms = rawPoly.split('+').filter(Boolean);
    const derivedTerms: string[] = [];
    for (const term of terms) {
      const m = term.match(/^(-?\d*(?:\.\d+)?)?\*?x(?:\^(-?\d+(?:\.\d+)?))?$/i);
      if (m) {
        const coeff = m[1] === undefined || m[1] === '' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
        const power = m[2] === undefined ? 1 : Number(m[2]);
        if (!Number.isFinite(coeff) || !Number.isFinite(power)) return null;
        if (power === 0) continue;
        const newCoeff = coeff * power;
        const newPower = power - 1;
        if (newPower === 0) derivedTerms.push(formatCleanNumber(newCoeff));
        else if (newPower === 1) derivedTerms.push(`${formatCleanNumber(newCoeff)}x`);
        else derivedTerms.push(`${formatCleanNumber(newCoeff)}x^${formatCleanNumber(newPower)}`);
      } else if (/^-?\d+(?:\.\d+)?$/.test(term)) {
        // constant -> 0
        continue;
      } else {
        return null;
      }
    }
    const finalAnswer = derivedTerms.length ? derivedTerms.join(' + ').replace(/\+ -/g, '- ') : '0';
    const steps = [
      `Apply the power rule $\\frac{d}{dx}(ax^n) = a\\cdot n\\,x^{n-1}$ to each term.`,
      `Result: **$${finalAnswer}$**`,
    ];
    return {
      handled: true,
      confidence: 0.97,
      category: 'calculus',
      finalAnswer,
      steps,
      answerText: `**Derivative:** **$${finalAnswer}$**\n\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  return null;
}

function trySolveUnitOrPhysics(q: string): MathSolverResult | null {
  // Unit conversion: "convert 5 km to m", "100 C to F", "72 km/h to m/s"
  const convMatch = q.match(/(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*(km\/h|m\/s|km|m|cm|mm|kg|g|c|celsius|f|fahrenheit|hours?|hrs?|minutes?|mins?)\s+(?:to|in|into)\s+(km\/h|m\/s|km|m|cm|mm|kg|g|c|celsius|f|fahrenheit|minutes?|mins?|seconds?|secs?)/i);
  if (convMatch) {
    const val = Number(convMatch[1]);
    const from = convMatch[2].toLowerCase();
    const to = convMatch[3].toLowerCase();

    let out: number | null = null;
    let formula = '';
    if (from === 'km' && to === 'm') {
      out = val * 1000;
      formula = `${val} \\times 1000`;
    } else if (from === 'm' && to === 'km') {
      out = val / 1000;
      formula = `${val} / 1000`;
    } else if (from === 'm' && to === 'cm') {
      out = val * 100;
      formula = `${val} \\times 100`;
    } else if (from === 'cm' && to === 'm') {
      out = val / 100;
      formula = `${val} / 100`;
    } else if (from === 'kg' && to === 'g') {
      out = val * 1000;
      formula = `${val} \\times 1000`;
    } else if (from === 'g' && to === 'kg') {
      out = val / 1000;
      formula = `${val} / 1000`;
    } else if (from === 'km/h' && to === 'm/s') {
      out = (val * 5) / 18;
      formula = `${val} \\times \\frac{5}{18}`;
    } else if (from === 'm/s' && to === 'km/h') {
      out = (val * 18) / 5;
      formula = `${val} \\times \\frac{18}{5}`;
    } else if ((from === 'c' || from === 'celsius') && (to === 'f' || to === 'fahrenheit')) {
      out = (val * 9) / 5 + 32;
      formula = `(${val} \\times \\frac{9}{5}) + 32`;
    } else if ((from === 'f' || from === 'fahrenheit') && (to === 'c' || to === 'celsius')) {
      out = ((val - 32) * 5) / 9;
      formula = `(${val} - 32) \\times \\frac{5}{9}`;
    } else if (from.startsWith('hour') || from.startsWith('hr')) {
      if (to.startsWith('min')) {
        out = val * 60;
        formula = `${val} \\times 60`;
      } else if (to.startsWith('sec')) {
        out = val * 3600;
        formula = `${val} \\times 3600`;
      }
    }

    if (out !== null) {
      const ans = `${formatCleanNumber(out, 4)} ${convMatch[3]}`;
      const steps = [
        `Conversion expression: $${formula} = \\mathbf{${formatCleanNumber(out, 4)}}$ ${convMatch[3]}`,
      ];
      return {
        handled: true,
        confidence: 0.99,
        category: 'unit_conversion',
        finalAnswer: ans,
        steps,
        answerText: `**Converted Value:** **${ans}**\n\n1. ${steps[0]}`,
      };
    }
  }

  // Physics Kinetic Energy: KE when mass = 10 kg and velocity = 5 m/s
  const keMatch = q.match(/kinetic\s+energy.*?(?:mass|m)\s*=?\s*(\d+(?:\.\d+)?)\s*(?:kg)?.*?(?:velocity|speed|v)\s*=?\s*(\d+(?:\.\d+)?)/i);
  if (keMatch) {
    const m = Number(keMatch[1]);
    const v = Number(keMatch[2]);
    const ke = 0.5 * m * v * v;
    const ans = `${formatCleanNumber(ke)} J`;
    const steps = [
      `Formula: $KE = \\frac{1}{2}mv^2$`,
      `Substitute $m = ${m}\\text{ kg}$, $v = ${v}\\text{ m/s}$: $KE = 0.5 \\times ${m} \\times ${v}^2 = \\mathbf{${ans}}$`,
    ];
    return {
      handled: true,
      confidence: 0.97,
      category: 'physics',
      finalAnswer: ans,
      steps,
      answerText: `**Kinetic Energy:** **${ans}**\n\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  return null;
}

function parseChemicalFormulaCounts(formula: string): Record<string, number> | null {
  const clean = formula.trim();
  if (!clean || !/^[A-Za-z0-9()]+$/.test(clean)) return null;

  let pos = 0;
  function parseGroup(): Record<string, number> {
    const counts: Record<string, number> = {};
    while (pos < clean.length) {
      const ch = clean[pos];
      if (ch === ')') break;
      if (ch === '(') {
        pos++;
        const inner = parseGroup();
        if (clean[pos] !== ')') throw new Error('Unmatched (');
        pos++;
        let numStr = '';
        while (pos < clean.length && /\d/.test(clean[pos])) numStr += clean[pos++];
        const mult = numStr ? Number(numStr) : 1;
        for (const [el, cnt] of Object.entries(inner)) {
          counts[el] = (counts[el] || 0) + cnt * mult;
        }
      } else if (/[A-Z]/.test(ch)) {
        let sym = clean[pos++];
        while (pos < clean.length && /[a-z]/.test(clean[pos])) sym += clean[pos++];
        let numStr = '';
        while (pos < clean.length && /\d/.test(clean[pos])) numStr += clean[pos++];
        const mult = numStr ? Number(numStr) : 1;
        counts[sym] = (counts[sym] || 0) + mult;
      } else {
        throw new Error('Invalid token in formula');
      }
    }
    return counts;
  }

  try {
    const counts = parseGroup();
    return Object.keys(counts).length > 0 ? counts : null;
  } catch {
    return null;
  }
}

function balanceChemicalEquation(rawEq: string): MathSolverResult | null {
  const arrowSplit = rawEq.replace(/^(?:balance(?:\s+equation)?\s*:?\s*)/i, '').split(/->|=>|→|=/);
  if (arrowSplit.length !== 2) return null;

  const reactants = arrowSplit[0].split('+').map((s) => s.trim().replace(/^\d+/, '')).filter(Boolean);
  const products = arrowSplit[1].split('+').map((s) => s.trim().replace(/^\d+/, '')).filter(Boolean);
  if (reactants.length === 0 || products.length === 0 || reactants.length + products.length > 8) {
    return null;
  }

  const allSpecies = [...reactants, ...products];
  const speciesCounts = allSpecies.map((sp) => parseChemicalFormulaCounts(sp));
  if (speciesCounts.some((c) => c === null)) return null;

  const elements = Array.from(
    new Set(speciesCounts.flatMap((c) => Object.keys(c as Record<string, number>)))
  );
  const rows = elements.length;
  const cols = allSpecies.length;

  // Build integer matrix A (rows x cols), reactants positive, products negative
  const mat: number[][] = elements.map((el) =>
    allSpecies.map((_, idx) => {
      const cnt = (speciesCounts[idx] as Record<string, number>)[el] || 0;
      return idx < reactants.length ? cnt : -cnt;
    })
  );

  // Use Gaussian elimination over rational numbers (numer/denom pairs)
  type Frac = { n: number; d: number };
  const normFrac = (n: number, d: number): Frac => {
    if (n === 0) return { n: 0, d: 1 };
    const sign = d < 0 ? -1 : 1;
    const g = gcd(n, d);
    return { n: (sign * n) / g, d: Math.abs(d) / g };
  };
  const subFrac = (a: Frac, b: Frac): Frac => normFrac(a.n * b.d - b.n * a.d, a.d * b.d);
  const mulFrac = (a: Frac, b: Frac): Frac => normFrac(a.n * b.n, a.d * b.d);
  const divFrac = (a: Frac, b: Frac): Frac => normFrac(a.n * b.d, a.d * b.n);

  const rref: Frac[][] = mat.map((r) => r.map((v) => ({ n: v, d: 1 })));
  let pivotRow = 0;
  const pivotCols: number[] = [];

  for (let col = 0; col < cols && pivotRow < rows; col++) {
    let sel = pivotRow;
    while (sel < rows && rref[sel][col].n === 0) sel++;
    if (sel === rows) continue;
    [rref[pivotRow], rref[sel]] = [rref[sel], rref[pivotRow]];
    const pv = rref[pivotRow][col];
    for (let c = col; c < cols; c++) {
      rref[pivotRow][c] = divFrac(rref[pivotRow][c], pv);
    }
    for (let r = 0; r < rows; r++) {
      if (r !== pivotRow && rref[r][col].n !== 0) {
        const factor = rref[r][col];
        for (let c = col; c < cols; c++) {
          rref[r][c] = subFrac(rref[r][c], mulFrac(factor, rref[pivotRow][c]));
        }
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  const freeCols = Array.from({ length: cols }, (_, i) => i).filter((c) => !pivotCols.includes(c));
  if (freeCols.length !== 1) return null; // Under/over-determined system -> let LLM verify

  const freeCol = freeCols[0];
  const vec: Frac[] = Array.from({ length: cols }, () => ({ n: 0, d: 1 }));
  vec[freeCol] = { n: 1, d: 1 };
  pivotCols.forEach((pCol, rIdx) => {
    const val = rref[rIdx][freeCol];
    vec[pCol] = { n: -val.n, d: val.d };
  });

  // Scale to positive integers
  let lcmDen = 1;
  for (const f of vec) {
    lcmDen = (lcmDen * f.d) / gcd(lcmDen, f.d);
  }
  let ints = vec.map((f) => (f.n * lcmDen) / f.d);
  if (ints.some((v) => v <= 0)) return null;
  const common = ints.reduce((acc, v) => gcd(acc, v), ints[0]);
  ints = ints.map((v) => v / common);

  const fmtSide = (species: string[], offset: number) =>
    species.map((sp, i) => `${ints[offset + i] === 1 ? '' : ints[offset + i]}${sp}`).join(' + ');

  const balanced = `${fmtSide(reactants, 0)} -> ${fmtSide(products, reactants.length)}`;
  const steps = [
    `List atoms present: ${elements.join(', ')}.`,
    `Set stoichiometric coefficients such that atom counts on reactants side equal products side.`,
    `Balanced Equation: **${balanced}**`,
  ];
  return {
    handled: true,
    confidence: 0.99,
    category: 'chemistry',
    finalAnswer: balanced,
    steps,
    answerText: `**Balanced Chemical Equation:** **${balanced}**\n\n### Atom Verification\n1. ${steps[0]}\n2. ${steps[1]}\n3. ${steps[2]}`,
  };
}

function trySolveChemistry(q: string): MathSolverResult | null {
  // 1. Chemical equation balancing e.g. "balance H2 + O2 -> H2O"
  if (/->|=>|→/.test(q)) {
    const balanced = balanceChemicalEquation(q);
    if (balanced) return balanced;
  }

  // 2. Molar / Molecular mass: "molar mass of H2SO4"
  const molarMatch = q.match(/(?:molar|molecular)\s+mass\s+(?:of\s+)?([A-Za-z0-9()]+)/i);
  if (molarMatch) {
    const formula = molarMatch[1];
    const counts = parseChemicalFormulaCounts(formula);
    if (!counts) return null;
    let total = 0;
    const breakdown: string[] = [];
    for (const [el, cnt] of Object.entries(counts)) {
      const mass = ATOMIC_MASSES[el];
      if (!mass) return null;
      total += mass * cnt;
      breakdown.push(`${cnt} × ${el} (${mass})`);
    }
    const ans = `${formatCleanNumber(total, 3)} g/mol`;
    const steps = [
      `Atomic composition of ${formula}: ${breakdown.join(' + ')}`,
      `Total Molar Mass = **${ans}**`,
    ];
    return {
      handled: true,
      confidence: 0.99,
      category: 'chemistry',
      finalAnswer: ans,
      steps,
      answerText: `**Molar Mass of ${formula}:** **${ans}**\n\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  // 3. Moles in X g of Formula
  const moleMatch = q.match(/(?:number\s+of\s+)?moles?\s+(?:in|of)\s+(\d+(?:\.\d+)?)\s*g(?:rams?)?\s+(?:of\s+)?([A-Za-z0-9()]+)/i);
  if (moleMatch) {
    const givenMass = Number(moleMatch[1]);
    const formula = moleMatch[2];
    const counts = parseChemicalFormulaCounts(formula);
    if (!counts) return null;
    let molarMass = 0;
    for (const [el, cnt] of Object.entries(counts)) {
      const m = ATOMIC_MASSES[el];
      if (!m) return null;
      molarMass += m * cnt;
    }
    const moles = givenMass / molarMass;
    const ans = `${formatCleanNumber(moles, 4)} mol`;
    const steps = [
      `Molar mass of ${formula} = ${formatCleanNumber(molarMass, 3)} g/mol`,
      `Formula: $n = \\frac{\\text{Given Mass}}{\\text{Molar Mass}} = \\frac{${givenMass}}{${formatCleanNumber(molarMass, 3)}} = \\mathbf{${ans}}$`,
    ];
    return {
      handled: true,
      confidence: 0.98,
      category: 'chemistry',
      finalAnswer: ans,
      steps,
      answerText: `**Number of Moles:** **${ans}**\n\n1. ${steps[0]}\n2. ${steps[1]}`,
    };
  }

  return null;
}

function tryEvaluateDirectArithmetic(rawQuery: string): MathSolverResult | null {
  const cleaned = rawQuery
    .replace(/^(?:what\s+is|calculate|compute|evaluate|simplify|find(?:\s+the\s+value\s+of)?)\s*:?\s*/i, '')
    .replace(/\?+$/, '')
    .trim();

  if (!cleaned || cleaned.includes('=') || /[a-z]{6,}/i.test(cleaned.replace(/\b(?:sind|cosd|tand|sqrt|cbrt|floor|round)\b/gi, ''))) {
    return null;
  }

  // Must look arithmetic/trigonometric/logarithmic
  if (!/[0-9]/.test(cleaned)) return null;
  if (!/[+\-*/^%!()]|sqrt|cbrt|log|ln|sin|cos|tan/i.test(cleaned)) return null;

  // Reject natural language sentences with unrelated English words
  const strippedFuncs = cleaned
    .replace(/\b(?:sqrt|cbrt|abs|sind|cosd|tand|sin|cos|tan|log10|log|ln|exp|pow|floor|ceil|round|pi|e)\b/gi, '')
    .trim();
  if (/[a-zA-Z]/.test(strippedFuncs)) return null;

  const evalRes = evaluateSafeMathExpression(cleaned);
  if (!evalRes.ok) return null;

  const finalAnswer = formatCleanNumber(evalRes.value, 6);
  const hasTrigOrLog = /\b(?:sin|cos|tan|log|ln|sqrt|cbrt)\b/i.test(cleaned);
  const category = hasTrigOrLog ? 'trigonometry' : 'arithmetic';
  const steps = [
    `Expression evaluated following BODMAS / operator precedence: \`${cleaned}\``,
    `Result: **${finalAnswer}**`,
  ];

  return {
    handled: true,
    confidence: 0.99,
    category,
    finalAnswer,
    steps,
    answerText: `**Answer:** **${finalAnswer}**\n\n### Verification\n1. ${steps[0]}\n2. ${steps[1]}`,
  };
}

export function solveMathOrScienceQuery(query: string): MathSolverResult {
  const q = (query || '').trim();
  if (!q || q.length > 350) {
    return { handled: false, confidence: 0, category: 'none', finalAnswer: '', steps: [], answerText: '' };
  }

  const handlers = [
    trySolveChemistry,
    trySolvePercentageOrRatio,
    trySolveAlgebra,
    trySolveGeometryOrCalculus,
    trySolveUnitOrPhysics,
    tryEvaluateDirectArithmetic,
  ];

  for (const fn of handlers) {
    const res = fn(q);
    if (res && res.handled) return res;
  }

  return { handled: false, confidence: 0, category: 'none', finalAnswer: '', steps: [], answerText: '' };
}
