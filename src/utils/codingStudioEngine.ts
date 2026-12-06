import type { CodingFile, CodingLanguageId } from '../types/index.ts';

export interface CodingLanguageMeta {
  id: CodingLanguageId;
  label: string;
  fileExtension: string;
  defaultFileName: string;
  executionMode: 'browser_iframe' | 'browser_sql' | 'browser_js' | 'browser_python' | 'browser_trace';
  executionBadge: string;
  starterCode: string;
  tutorials: Array<{
    id: string;
    level: 'Beginner' | 'Intermediate' | 'Advanced';
    title: string;
    summary: string;
    exampleCode: string;
  }>;
  challenges: Array<{
    id: string;
    title: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    prompt: string;
    starterCode: string;
    expectedOutputContains: string[];
    xpReward: number;
  }>;
  quiz: Array<{
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export const CODING_LANGUAGES: CodingLanguageMeta[] = [
  {
    id: 'html',
    label: 'HTML',
    fileExtension: 'html',
    defaultFileName: 'index.html',
    executionMode: 'browser_iframe',
    executionBadge: 'Live Sandboxed DOM Preview',
    starterCode: `<!DOCTYPE html>
<html>
  <head>
    <style>
      body { font-family: system-ui, sans-serif; padding: 24px; background: #0f172a; color: #f8fafc; }
      .card { background: #1e293b; border: 1px solid #38bdf8; border-radius: 16px; padding: 20px; }
      h1 { color: #38bdf8; margin: 0 0 8px; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Hello NEXORA Coding Studio!</h1>
      <p>Edit this HTML &amp; CSS to build an interactive webpage.</p>
      <button onclick="document.getElementById('msg').textContent='Clicked!'">Test Click</button>
      <p id="msg"></p>
    </div>
  </body>
</html>`,
    tutorials: [
      {
        id: 'html_b1',
        level: 'Beginner',
        title: 'Semantic Page Structure',
        summary: 'Use <header>, <main>, <section>, and <footer> to structure clean accessible HTML5 documents.',
        exampleCode: `<main>\n  <h1>ICSE Physics Notes</h1>\n  <section>\n    <h2>Newton's Laws</h2>\n    <p>Force equals mass times acceleration.</p>\n  </section>\n</main>`,
      },
      {
        id: 'html_i1',
        level: 'Intermediate',
        title: 'Forms & Input Validation',
        summary: 'Build interactive student forms with required, min/max, and semantic <label> elements.',
        exampleCode: `<form>\n  <label>Score: <input type="number" min="0" max="100" value="95" /></label>\n  <button type="submit">Submit</button>\n</form>`,
      },
    ],
    challenges: [
      {
        id: 'html_c1',
        title: 'Build a Science Formula Card',
        difficulty: 'Easy',
        prompt: 'Create an HTML snippet containing an <h1> heading with "Ohm Law" and a paragraph with "V = IR".',
        starterCode: `<div>\n  <!-- Add your h1 and p tags -->\n  <h1>Ohm Law</h1>\n  <p>V = IR</p>\n</div>`,
        expectedOutputContains: ['Ohm Law', 'V = IR'],
        xpReward: 30,
      },
    ],
    quiz: [
      {
        id: 'html_q1',
        question: 'Which HTML tag defines the largest semantic heading?',
        options: ['<h6>', '<h1>', '<head>', '<title>'],
        correctIndex: 1,
        explanation: '<h1> defines the top-level heading in the page body.',
      },
    ],
  },
  {
    id: 'css',
    label: 'CSS',
    fileExtension: 'css',
    defaultFileName: 'styles.css',
    executionMode: 'browser_iframe',
    executionBadge: 'Live Sandboxed CSS Preview',
    starterCode: `.card {
  max-width: 420px;
  margin: 24px auto;
  padding: 20px;
  border-radius: 16px;
  background: linear-gradient(135deg, #312e81, #0f172a);
  color: #f8fafc;
  font-family: system-ui, sans-serif;
  border: 1px solid #6366f1;
}
.badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  background: #22d3ee;
  color: #082f49;
  font-weight: 700;
  font-size: 12px;
}`,
    tutorials: [
      {
        id: 'css_b1',
        level: 'Beginner',
        title: 'Flexbox Alignment',
        summary: 'Center items cleanly using display: flex, justify-content, and align-items.',
        exampleCode: `.row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }`,
      },
      {
        id: 'css_i1',
        level: 'Intermediate',
        title: 'Responsive CSS Grid',
        summary: 'Create fluid card layouts with repeat(auto-fit, minmax(200px, 1fr)).',
        exampleCode: `.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }`,
      },
    ],
    challenges: [
      {
        id: 'css_c1',
        title: 'Style a Neon Button',
        difficulty: 'Easy',
        prompt: 'Write CSS for `.card` with `border-radius` and `padding` properties.',
        starterCode: `.card {\n  background: #0f172a;\n  color: white;\n  padding: 16px;\n  border-radius: 12px;\n}`,
        expectedOutputContains: ['border-radius', 'padding'],
        xpReward: 25,
      },
    ],
    quiz: [
      {
        id: 'css_q1',
        question: 'Which CSS property controls space INSIDE an element border?',
        options: ['margin', 'padding', 'gap', 'border-spacing'],
        correctIndex: 1,
        explanation: 'Padding creates space inside the border; margin creates space outside.',
      },
    ],
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    fileExtension: 'js',
    defaultFileName: 'main.js',
    executionMode: 'browser_js',
    executionBadge: 'Sandboxed JS Worker/Iframe',
    starterCode: `// NEXORA JavaScript Sandbox
function factorial(n) {
  let ans = 1;
  for (let i = 2; i <= n; i++) {
    ans *= i;
  }
  return ans;
}

for (let k = 1; k <= 5; k++) {
  console.log("factorial(" + k + ") =", factorial(k));
}`,
    tutorials: [
      {
        id: 'js_b1',
        level: 'Beginner',
        title: 'Variables, Loops & Functions',
        summary: 'Declare constants with const, loop counters with let, and write reusable arrow/standard functions.',
        exampleCode: `const nums = [2, 4, 6];\nconst squares = nums.map((x) => x * x);\nconsole.log(squares);`,
      },
      {
        id: 'js_a1',
        level: 'Advanced',
        title: 'Closures & Higher-Order Functions',
        summary: 'Functions remember their lexical scope even when returned from another function.',
        exampleCode: `function makeCounter(start = 0) {\n  let count = start;\n  return () => ++count;\n}\nconst next = makeCounter(10);\nconsole.log(next(), next());`,
      },
    ],
    challenges: [
      {
        id: 'js_c1',
        title: 'Sum of Even Numbers (1..10)',
        difficulty: 'Easy',
        prompt: 'Write JavaScript that prints the sum of all even numbers from 1 to 10 (30) using console.log.',
        starterCode: `let sum = 0;\nfor (let i = 1; i <= 10; i++) {\n  if (i % 2 === 0) sum += i;\n}\nconsole.log("Sum:", sum);`,
        expectedOutputContains: ['30'],
        xpReward: 35,
      },
    ],
    quiz: [
      {
        id: 'js_q1',
        question: 'What is typeof null in JavaScript?',
        options: ['"null"', '"undefined"', '"object"', '"boolean"'],
        correctIndex: 2,
        explanation: 'Due to a historic JS behavior, typeof null evaluates to "object".',
      },
    ],
  },
  {
    id: 'python',
    label: 'Python',
    fileExtension: 'py',
    defaultFileName: 'solution.py',
    executionMode: 'browser_python',
    executionBadge: 'Browser Python Interpreter',
    starterCode: `# NEXORA Python Runner
def kinetic_energy(mass, velocity):
    return 0.5 * mass * velocity * velocity

ke = kinetic_energy(4, 5)
print("Kinetic Energy:", ke)

for i in range(1, 5):
    print("Square of", i, "is", i * i)`,
    tutorials: [
      {
        id: 'py_b1',
        level: 'Beginner',
        title: 'Python Print, Loops & range()',
        summary: 'Use indented blocks with def, for i in range(...), and if/else without braces.',
        exampleCode: `total = 0\nfor i in range(1, 6):\n    total = total + i\nprint("Total:", total)`,
      },
      {
        id: 'py_i1',
        level: 'Intermediate',
        title: 'Functions & Recursion',
        summary: 'Define clean functions with def and return computed results.',
        exampleCode: `def fib(n):\n    if n <= 1:\n        return n\n    return fib(n - 1) + fib(n - 2)\nprint(fib(6))`,
      },
    ],
    challenges: [
      {
        id: 'py_c1',
        title: 'Print First 5 Multiples of 3',
        difficulty: 'Easy',
        prompt: 'Use a for loop with range(1, 6) to print 3, 6, 9, 12, 15.',
        starterCode: `for i in range(1, 6):\n    print(i * 3)`,
        expectedOutputContains: ['3', '6', '9', '12', '15'],
        xpReward: 35,
      },
    ],
    quiz: [
      {
        id: 'py_q1',
        question: 'What does list(range(1, 4)) produce in Python?',
        options: ['[1, 2, 3, 4]', '[1, 2, 3]', '[0, 1, 2, 3]', '[2, 3, 4]'],
        correctIndex: 1,
        explanation: 'range(start, stop) includes start and excludes stop.',
      },
    ],
  },
  {
    id: 'c',
    label: 'C',
    fileExtension: 'c',
    defaultFileName: 'program.c',
    executionMode: 'browser_trace',
    executionBadge: 'Browser C Educational Runner & Syntax Check',
    starterCode: `#include <stdio.h>

int main() {
    int a = 12;
    int b = 8;
    int sum = a + b;
    printf("Sum = %d\\n", sum);
    for (int i = 1; i <= 3; i++) {
        printf("Step %d\\n", i);
    }
    return 0;
}`,
    tutorials: [
      {
        id: 'c_b1',
        level: 'Beginner',
        title: 'main(), Variables & printf',
        summary: 'Every C program enters at int main(). Remember semicolons and #include <stdio.h>.',
        exampleCode: `#include <stdio.h>\nint main() {\n    int x = 10;\n    printf("x = %d\\n", x);\n    return 0;\n}`,
      },
    ],
    challenges: [
      {
        id: 'c_c1',
        title: 'Compute Rectangle Area in C',
        difficulty: 'Easy',
        prompt: 'Compute area = length * width (with length = 7, width = 6) and print 42 via printf.',
        starterCode: `#include <stdio.h>\nint main() {\n    int length = 7;\n    int width = 6;\n    int area = length * width;\n    printf("Area = %d\\n", area);\n    return 0;\n}`,
        expectedOutputContains: ['42'],
        xpReward: 40,
      },
    ],
    quiz: [
      {
        id: 'c_q1',
        question: 'Which format specifier prints a signed integer in printf()?',
        options: ['%f', '%c', '%d', '%s'],
        correctIndex: 2,
        explanation: '%d (or %i) formats signed decimal integers in C printf.',
      },
    ],
  },
  {
    id: 'cpp',
    label: 'C++',
    fileExtension: 'cpp',
    defaultFileName: 'main.cpp',
    executionMode: 'browser_trace',
    executionBadge: 'Browser C++ Educational Runner & Syntax Check',
    starterCode: `#include <iostream>
using namespace std;

int main() {
    int n = 5;
    int sq = n * n;
    cout << "Square of 5 = " << sq << endl;
    return 0;
}`,
    tutorials: [
      {
        id: 'cpp_b1',
        level: 'Beginner',
        title: 'Streams (cout) & Variables',
        summary: 'Use #include <iostream> and cout << value << endl; for clean C++ output.',
        exampleCode: `#include <iostream>\nusing namespace std;\nint main() {\n    cout << "NEXORA C++" << endl;\n    return 0;\n}`,
      },
    ],
    challenges: [
      {
        id: 'cpp_c1',
        title: 'Print Cube of 4',
        difficulty: 'Easy',
        prompt: 'Calculate 4 * 4 * 4 and output 64 using cout.',
        starterCode: `#include <iostream>\nusing namespace std;\nint main() {\n    int n = 4;\n    int cube = n * n * n;\n    cout << "Cube = " << cube << endl;\n    return 0;\n}`,
        expectedOutputContains: ['64'],
        xpReward: 40,
      },
    ],
    quiz: [
      {
        id: 'cpp_q1',
        question: 'Which header provides std::cout and std::cin in C++?',
        options: ['<stdio.h>', '<iostream>', '<vector>', '<string>'],
        correctIndex: 1,
        explanation: '<iostream> defines standard stream objects cin and cout.',
      },
    ],
  },
  {
    id: 'java',
    label: 'Java',
    fileExtension: 'java',
    defaultFileName: 'Main.java',
    executionMode: 'browser_trace',
    executionBadge: 'Browser Java Educational Runner & Syntax Check',
    starterCode: `public class Main {
    public static void main(String[] args) {
        int marks = 92;
        int bonus = 8;
        int total = marks + bonus;
        System.out.println("Total Score: " + total);
    }
}`,
    tutorials: [
      {
        id: 'java_b1',
        level: 'Beginner',
        title: 'ICSE Class & main() Basics',
        summary: 'In Java (ICSE Computer Applications), code lives inside a class with public static void main(String[] args).',
        exampleCode: `public class Demo {\n    public static void main(String[] args) {\n        System.out.println("Hello ICSE Java");\n    }\n}`,
      },
    ],
    challenges: [
      {
        id: 'java_c1',
        title: 'ICSE Average Marks Calculator',
        difficulty: 'Easy',
        prompt: 'Print the average of 80 and 90 (85) using System.out.println.',
        starterCode: `public class Main {\n    public static void main(String[] args) {\n        int a = 80;\n        int b = 90;\n        int avg = (a + b) / 2;\n        System.out.println("Average = " + avg);\n    }\n}`,
        expectedOutputContains: ['85'],
        xpReward: 40,
      },
    ],
    quiz: [
      {
        id: 'java_q1',
        question: 'What is the size of an int data type in Java?',
        options: ['16 bits', '32 bits', '64 bits', 'Platform dependent'],
        correctIndex: 1,
        explanation: 'In Java, int is always a 32-bit signed two’s complement integer.',
      },
    ],
  },
  {
    id: 'sql',
    label: 'SQL',
    fileExtension: 'sql',
    defaultFileName: 'query.sql',
    executionMode: 'browser_sql',
    executionBadge: 'In-Browser Deterministic SQL Engine',
    starterCode: `CREATE TABLE students (id INT, name TEXT, score INT, subject TEXT);
INSERT INTO students VALUES (1, 'Aarav', 94, 'Physics');
INSERT INTO students VALUES (2, 'Diya', 89, 'Chemistry');
INSERT INTO students VALUES (3, 'Kabir', 98, 'Mathematics');
INSERT INTO students VALUES (4, 'Meera', 85, 'Physics');

SELECT name, subject, score
FROM students
WHERE score >= 88
ORDER BY score DESC;`,
    tutorials: [
      {
        id: 'sql_b1',
        level: 'Beginner',
        title: 'SELECT, WHERE & ORDER BY',
        summary: 'Filter rows with WHERE and sort query results ascending (ASC) or descending (DESC).',
        exampleCode: `SELECT name, score FROM students WHERE score > 90 ORDER BY score DESC;`,
      },
    ],
    challenges: [
      {
        id: 'sql_c1',
        title: 'Filter Physics Toppers',
        difficulty: 'Easy',
        prompt: 'Create table & rows, then SELECT Physics students ordered by score DESC.',
        starterCode: `CREATE TABLE marks (name TEXT, subject TEXT, score INT);
INSERT INTO marks VALUES ('Aarav', 'Physics', 94);
INSERT INTO marks VALUES ('Diya', 'Chemistry', 91);
INSERT INTO marks VALUES ('Meera', 'Physics', 88);
SELECT name, score FROM marks WHERE subject = 'Physics' ORDER BY score DESC;`,
        expectedOutputContains: ['Aarav', '94'],
        xpReward: 40,
      },
    ],
    quiz: [
      {
        id: 'sql_q1',
        question: 'Which SQL clause sorts returned rows in descending order?',
        options: ['GROUP BY DESC', 'SORT BY DESC', 'ORDER BY col DESC', 'WHERE ORDER DESC'],
        correctIndex: 2,
        explanation: 'ORDER BY column_name DESC sorts query rows from highest to lowest.',
      },
    ],
  },
];

export interface SyntaxDiagnostic {
  line: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface SqlResultTable {
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
}

export interface CodingExecutionResult {
  ok: boolean;
  outputLines: string[];
  errors: SyntaxDiagnostic[];
  sqlTables?: SqlResultTable[];
  previewHtml?: string;
  executionNotice?: string;
}

export function lintCodeSyntax(language: CodingLanguageId, code: string): SyntaxDiagnostic[] {
  const diagnostics: SyntaxDiagnostic[] = [];
  const lines = String(code || '').split(/\r?\n/);

  if (!code.trim()) {
    diagnostics.push({ line: 1, severity: 'warning', message: 'Editor is empty.' });
    return diagnostics;
  }

  // Balanced braces / parens / brackets for C-like & JS/CSS
  if (['javascript', 'c', 'cpp', 'java', 'css', 'python', 'sql'].includes(language)) {
    const stack: Array<{ ch: string; line: number }> = [];
    const pairs: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
    const closing: Record<string, string> = { ')': '(', '}': '{', ']': '[' };

    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      let inQuote: string | null = null;
      for (let i = 0; i < rawLine.length; i += 1) {
        const ch = rawLine[i];
        if (inQuote) {
          if (ch === inQuote && rawLine[i - 1] !== '\\') inQuote = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
          inQuote = ch;
          continue;
        }
        if (language === 'python' && ch === '#') break;
        if (['javascript', 'c', 'cpp', 'java'].includes(language) && ch === '/' && rawLine[i + 1] === '/') break;
        if (pairs[ch]) stack.push({ ch, line: lineNum });
        else if (closing[ch]) {
          const top = stack.pop();
          if (!top || top.ch !== closing[ch]) {
            diagnostics.push({
              line: lineNum,
              severity: 'error',
              message: `Unmatched closing '${ch}' on line ${lineNum}.`,
            });
          }
        }
      }
      if (inQuote) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          message: `Unterminated string literal (${inQuote}) on line ${lineNum}.`,
        });
      }
    });

    while (stack.length > 0) {
      const unclosed = stack.pop()!;
      diagnostics.push({
        line: unclosed.line,
        severity: 'error',
        message: `Unclosed '${unclosed.ch}' opened on line ${unclosed.line}.`,
      });
    }
  }

  if (language === 'c' || language === 'cpp' || language === 'java') {
    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      const trimmed = rawLine.replace(/\/\/.*$/, '').trim();
      if (!trimmed) return;
      if (trimmed.startsWith('#') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
      if (/^(for|if|else|while|switch|class|public|private)\b/.test(trimmed)) return;
      if (trimmed.endsWith('{') || trimmed.endsWith('}') || trimmed.endsWith(':') || trimmed.endsWith(',')) return;
      if (trimmed.endsWith(')')) return; // function header or control
      if (!trimmed.endsWith(';')) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          message: `Missing semicolon ';' at end of line ${lineNum}.`,
        });
      }
    });
  }

  return diagnostics;
}

// =============================================================================
// IN-BROWSER DETERMINISTIC SQL ENGINE
// =============================================================================

function splitSqlValues(raw: string): Array<string | number | null> {
  const result: Array<string | number | null> = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "'" && raw[i - 1] !== '\\') {
      inQuote = !inQuote;
      cur += ch;
      continue;
    }
    if (ch === ',' && !inQuote) {
      result.push(parseSqlLiteral(cur.trim()));
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim().length > 0) result.push(parseSqlLiteral(cur.trim()));
  return result;
}

function parseSqlLiteral(tok: string): string | number | null {
  if (/^null$/i.test(tok)) return null;
  if ((tok.startsWith("'") && tok.endsWith("'")) || (tok.startsWith('"') && tok.endsWith('"'))) {
    return tok.slice(1, -1);
  }
  const num = Number(tok);
  return Number.isFinite(num) && tok !== '' ? num : tok;
}

export function executeSqlScript(script: string): CodingExecutionResult {
  const diagnostics = lintCodeSyntax('sql', script);
  if (diagnostics.some((d) => d.severity === 'error')) {
    return {
      ok: false,
      outputLines: diagnostics.map((d) => `Line ${d.line}: ${d.message}`),
      errors: diagnostics,
    };
  }

  const tables = new Map<
    string,
    { columns: string[]; rows: Array<Record<string, string | number | null>> }
  >();
  const outputLines: string[] = [];
  const sqlTables: SqlResultTable[] = [];

  const statements = script
    .replace(/--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    for (const stmt of statements) {
      const createMatch = stmt.match(/^CREATE\s+TABLE\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([\s\S]+)\)$/i);
      if (createMatch) {
        const tableName = createMatch[1].toLowerCase();
        const cols = createMatch[2]
          .split(',')
          .map((c) => c.trim().split(/\s+/)[0])
          .filter(Boolean);
        tables.set(tableName, { columns: cols, rows: [] });
        outputLines.push(`Table '${tableName}' created (${cols.join(', ')}).`);
        continue;
      }

      const insertMatch = stmt.match(
        /^INSERT\s+INTO\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s*\(([^)]+)\))?\s+VALUES\s*\(([\s\S]+)\)$/i
      );
      if (insertMatch) {
        const tableName = insertMatch[1].toLowerCase();
        const table = tables.get(tableName);
        if (!table) throw new Error(`Table '${tableName}' does not exist.`);
        const targetCols = insertMatch[2]
          ? insertMatch[2].split(',').map((c) => c.trim())
          : table.columns;
        const vals = splitSqlValues(insertMatch[3]);
        const row: Record<string, string | number | null> = {};
        table.columns.forEach((col) => {
          row[col] = null;
        });
        targetCols.forEach((col, i) => {
          row[col] = vals[i] ?? null;
        });
        table.rows.push(row);
        outputLines.push(`Inserted 1 row into '${tableName}'.`);
        continue;
      }

      const selectMatch = stmt.match(
        /^SELECT\s+([\s\S]+?)\s+FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i
      );
      if (selectMatch) {
        const selectExpr = selectMatch[1].trim();
        const tableName = selectMatch[2].toLowerCase();
        const whereExpr = selectMatch[3]?.trim();
        const orderCol = selectMatch[4]?.trim();
        const orderDir = (selectMatch[5] || 'ASC').toUpperCase();
        const limitNum = selectMatch[6] ? Number(selectMatch[6]) : undefined;

        const table = tables.get(tableName);
        if (!table) throw new Error(`Table '${tableName}' does not exist.`);

        let rows = [...table.rows];
        if (whereExpr) {
          const condMatch = whereExpr.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(=|!=|>=|<=|>|<)\s*(.+)$/);
          if (!condMatch) throw new Error(`Unsupported WHERE clause: ${whereExpr}`);
          const [, col, op, rhsRaw] = condMatch;
          const rhs = parseSqlLiteral(rhsRaw.trim());
          rows = rows.filter((r) => {
            const lhs = r[col];
            if (op === '=') return lhs === rhs;
            if (op === '!=') return lhs !== rhs;
            if (typeof lhs === 'number' && typeof rhs === 'number') {
              if (op === '>') return lhs > rhs;
              if (op === '<') return lhs < rhs;
              if (op === '>=') return lhs >= rhs;
              if (op === '<=') return lhs <= rhs;
            }
            return false;
          });
        }

        if (orderCol) {
          rows.sort((a, b) => {
            const va = a[orderCol];
            const vb = b[orderCol];
            if (va === vb) return 0;
            if (va === null) return 1;
            if (vb === null) return -1;
            const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
            return orderDir === 'DESC' ? -cmp : cmp;
          });
        }

        if (typeof limitNum === 'number') {
          rows = rows.slice(0, limitNum);
        }

        // Aggregates: COUNT(*), AVG(col), SUM(col), MAX(col), MIN(col)
        const aggMatch = selectExpr.match(/^(COUNT|SUM|AVG|MAX|MIN)\(([^)]+)\)$/i);
        if (aggMatch) {
          const fn = aggMatch[1].toUpperCase();
          const arg = aggMatch[2].trim();
          const alias = `${fn}(${arg})`;
          let val: number | null = 0;
          if (fn === 'COUNT') {
            val = rows.length;
          } else {
            const nums = rows.map((r) => Number(r[arg])).filter((n) => Number.isFinite(n));
            if (nums.length === 0) val = null;
            else if (fn === 'SUM') val = nums.reduce((acc, x) => acc + x, 0);
            else if (fn === 'AVG') val = Number((nums.reduce((acc, x) => acc + x, 0) / nums.length).toFixed(2));
            else if (fn === 'MAX') val = Math.max(...nums);
            else if (fn === 'MIN') val = Math.min(...nums);
          }
          sqlTables.push({ columns: [alias], rows: [{ [alias]: val }] });
          outputLines.push(`${alias} = ${val}`);
          continue;
        }

        const cols =
          selectExpr === '*'
            ? table.columns
            : selectExpr.split(',').map((c) => c.trim());
        const projectedRows = rows.map((r) => {
          const out: Record<string, string | number | null> = {};
          cols.forEach((c) => {
            out[c] = r[c] ?? null;
          });
          return out;
        });

        sqlTables.push({ columns: cols, rows: projectedRows });
        outputLines.push(`Query returned ${projectedRows.length} row(s).`);
        projectedRows.forEach((r) => {
          outputLines.push(cols.map((c) => `${c}: ${r[c]}`).join(' | '));
        });
        continue;
      }

      throw new Error(`Unsupported or malformed SQL statement: "${stmt.slice(0, 80)}"`);
    }

    return { ok: true, outputLines, errors: [], sqlTables };
  } catch (err: any) {
    return {
      ok: false,
      outputLines: [err?.message || 'SQL execution failed.'],
      errors: [{ line: 1, severity: 'error', message: err?.message || 'SQL error' }],
      sqlTables,
    };
  }
}

// =============================================================================
// IN-BROWSER EDUCATIONAL PYTHON / C / C++ / JAVA INTERPRETER
// =============================================================================

function evalSafeExpr(expr: string, env: Record<string, any>): any {
  const trimmed = expr.trim();
  // Safe expression evaluator: tokenize strings, numbers, identifiers, operators
  if (!trimmed) return undefined;
  const resolved = trimmed.replace(/\b([A-Za-z_][A-Za-z0-9_]*)\b/g, (full, ident) => {
    if (ident === 'true' || ident === 'True') return 'true';
    if (ident === 'false' || ident === 'False') return 'false';
    if (Object.prototype.hasOwnProperty.call(env, ident)) {
      return JSON.stringify(env[ident]);
    }
    return full;
  });

  // Reject dangerous globals / property chains
  if (/(window|document|globalThis|process|require|import|Function|eval|fetch)/i.test(resolved)) {
    throw new Error(`Disallowed identifier in expression: ${trimmed}`);
  }
  const fn = new Function(`"use strict"; return (${resolved});`);
  return fn();
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < argStr.length; i += 1) {
    const ch = argStr[i];
    if (quote) {
      cur += ch;
      if (ch === quote && argStr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

export function executePythonSubset(code: string): CodingExecutionResult {
  const diagnostics = lintCodeSyntax('python', code);
  if (diagnostics.some((d) => d.severity === 'error')) {
    return {
      ok: false,
      outputLines: diagnostics.map((d) => `Line ${d.line}: ${d.message}`),
      errors: diagnostics,
    };
  }

  const lines = code.split(/\r?\n/);
  const outputLines: string[] = [];
  const functions = new Map<string, { params: string[]; body: Array<{ indent: number; text: string }> }>();
  const globalEnv: Record<string, any> = {};
  let steps = 0;
  const MAX_STEPS = 800;

  function evalPyValue(raw: string, env: Record<string, any>): any {
    const trimmed = raw.trim();
    const callMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\(([\s\S]*)\)$/);
    if (callMatch && functions.has(callMatch[1])) {
      const fnDef = functions.get(callMatch[1])!;
      const argVals = callMatch[2].trim()
        ? splitTopLevelArgs(callMatch[2]).map((a) => evalPyValue(a, env))
        : [];
      const localEnv: Record<string, any> = { ...env };
      fnDef.params.forEach((p, idx) => {
        localEnv[p] = argVals[idx];
      });
      return runBlock(fnDef.body, 0, localEnv).returnValue;
    }
    // Replace any inline function calls recursively inside expressions
    let expr = trimmed;
    for (const [fnName] of functions) {
      const re = new RegExp(`\\b${fnName}\\(([^()]*)\\)`, 'g');
      expr = expr.replace(re, (_, argStr) => {
        const argVals = argStr.trim()
          ? splitTopLevelArgs(argStr).map((a: string) => evalPyValue(a, env))
          : [];
        const fnDef = functions.get(fnName)!;
        const localEnv: Record<string, any> = { ...env };
        fnDef.params.forEach((p, idx) => {
          localEnv[p] = argVals[idx];
        });
        return JSON.stringify(runBlock(fnDef.body, 0, localEnv).returnValue);
      });
    }
    expr = expr.replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\s+/g, '!');
    return evalSafeExpr(expr, env);
  }

  function runBlock(
    blockLines: Array<{ indent: number; text: string }>,
    startIdx: number,
    env: Record<string, any>
  ): { returned: boolean; returnValue: any } {
    let i = startIdx;
    while (i < blockLines.length) {
      steps += 1;
      if (steps > MAX_STEPS) throw new Error('Execution step limit exceeded (possible infinite loop).');

      const cur = blockLines[i];
      const text = cur.text.trim();
      if (!text || text.startsWith('#')) {
        i += 1;
        continue;
      }

      if (text.startsWith('def ')) {
        const defMatch = text.match(/^def\s+([A-Za-z_][A-Za-z0-9_]*)\(([^)]*)\)\s*:$/);
        if (!defMatch) throw new Error(`Invalid function definition: ${text}`);
        const fnName = defMatch[1];
        const params = defMatch[2]
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        const body: Array<{ indent: number; text: string }> = [];
        i += 1;
        while (i < blockLines.length && (blockLines[i].text.trim() === '' || blockLines[i].indent > cur.indent)) {
          if (blockLines[i].text.trim()) body.push(blockLines[i]);
          i += 1;
        }
        functions.set(fnName, { params, body });
        continue;
      }

      if (text.startsWith('for ')) {
        const forMatch = text.match(/^for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+range\(([^)]+)\)\s*:$/);
        if (!forMatch) throw new Error(`Unsupported for-loop syntax: ${text}`);
        const varName = forMatch[1];
        const rangeArgs = splitTopLevelArgs(forMatch[2]).map((a) => Number(evalPyValue(a, env)));
        const startVal = rangeArgs.length >= 2 ? rangeArgs[0] : 0;
        const stopVal = rangeArgs.length >= 2 ? rangeArgs[1] : rangeArgs[0];
        const stepVal = rangeArgs.length >= 3 ? rangeArgs[2] : 1;

        const body: Array<{ indent: number; text: string }> = [];
        i += 1;
        while (i < blockLines.length && (blockLines[i].text.trim() === '' || blockLines[i].indent > cur.indent)) {
          if (blockLines[i].text.trim()) body.push(blockLines[i]);
          i += 1;
        }

        for (let v = startVal; stepVal > 0 ? v < stopVal : v > stopVal; v += stepVal) {
          env[varName] = v;
          const res = runBlock(body, 0, env);
          if (res.returned) return res;
        }
        continue;
      }

      if (text.startsWith('if ')) {
        const ifMatch = text.match(/^if\s+(.+):$/);
        if (!ifMatch) throw new Error(`Invalid if statement: ${text}`);
        const cond = Boolean(evalPyValue(ifMatch[1], env));
        const ifBody: Array<{ indent: number; text: string }> = [];
        const elseBody: Array<{ indent: number; text: string }> = [];
        i += 1;
        while (i < blockLines.length && (blockLines[i].text.trim() === '' || blockLines[i].indent > cur.indent)) {
          if (blockLines[i].text.trim()) ifBody.push(blockLines[i]);
          i += 1;
        }
        if (i < blockLines.length && blockLines[i].indent === cur.indent && blockLines[i].text.trim() === 'else:') {
          i += 1;
          while (i < blockLines.length && (blockLines[i].text.trim() === '' || blockLines[i].indent > cur.indent)) {
            if (blockLines[i].text.trim()) elseBody.push(blockLines[i]);
            i += 1;
          }
        }
        const chosen = cond ? ifBody : elseBody;
        if (chosen.length > 0) {
          const res = runBlock(chosen, 0, env);
          if (res.returned) return res;
        }
        continue;
      }

      if (text.startsWith('return ')) {
        return { returned: true, returnValue: evalPyValue(text.slice(7), env) };
      }

      const printMatch = text.match(/^print\(([\s\S]*)\)$/);
      if (printMatch) {
        const args = printMatch[1].trim()
          ? splitTopLevelArgs(printMatch[1]).map((a) => evalPyValue(a, env))
          : [''];
        outputLines.push(args.map((v) => String(v)).join(' '));
        i += 1;
        continue;
      }

      const assignMatch = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*([+\-*]?=)\s*(.+)$/);
      if (assignMatch) {
        const [, varName, op, rhs] = assignMatch;
        const val = evalPyValue(rhs, env);
        if (op === '=') env[varName] = val;
        else if (op === '+=') env[varName] = (env[varName] || 0) + val;
        else if (op === '-=') env[varName] = (env[varName] || 0) - val;
        else if (op === '*=') env[varName] = (env[varName] || 0) * val;
        i += 1;
        continue;
      }

      throw new Error(`Unsupported Python statement: "${text}"`);
    }
    return { returned: false, returnValue: undefined };
  }

  try {
    const structured = lines.map((raw) => ({
      indent: raw.search(/\S|$/),
      text: raw,
    }));
    runBlock(structured, 0, globalEnv);
    return {
      ok: true,
      outputLines: outputLines.length ? outputLines : ['Program finished with no output.'],
      errors: [],
      executionNotice: 'Executed inside NEXORA Browser Python Subset Interpreter.',
    };
  } catch (err: any) {
    return {
      ok: false,
      outputLines: [err?.message || 'Python runtime error'],
      errors: [{ line: 1, severity: 'error', message: err?.message || 'Python error' }],
    };
  }
}

export function executeClikeTrace(language: 'c' | 'cpp' | 'java', code: string): CodingExecutionResult {
  const diagnostics = lintCodeSyntax(language, code);
  if (diagnostics.some((d) => d.severity === 'error')) {
    return {
      ok: false,
      outputLines: diagnostics.map((d) => `Line ${d.line}: ${d.message}`),
      errors: diagnostics,
    };
  }

  const rawLines = code.split(/\r?\n/);
  const lines: string[] = [];
  for (const rl of rawLines) {
    const cleaned = rl.replace(/\/\/.*$/, '').trim();
    if (!cleaned) continue;
    if (/^\s*(for|#|\{|})/.test(cleaned) || !cleaned.includes(';')) {
      lines.push(cleaned);
    } else {
      // Split multiple statements on a single line cleanly while preserving {...}
      const normalized = cleaned
        .replace(/public\s+class\s+[^{]+\{/g, '')
        .replace(/public\s+static\s+void\s+main\([^)]*\)\s*\{/g, '')
        .replace(/int\s+main\([^)]*\)\s*\{/g, '')
        .replace(/\}\s*$/g, '');
      normalized
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((s) => lines.push(s.endsWith('{') || s.endsWith('}') ? s : `${s};`));
    }
  }
  const env: Record<string, any> = {};
  const outputLines: string[] = [];

  try {
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx].replace(/\/\/.*$/, '').trim();
      if (!line || line.startsWith('#') || line.startsWith('using ') || line.startsWith('public class ') || line === '{' || line === '}' || line.startsWith('return ')) {
        continue;
      }
      if (/^(int\s+main|public\s+static\s+void\s+main)/.test(line)) continue;

      // Variable declaration e.g. int a = 12; double x = 4.5;
      const declMatch = line.match(/^(?:int|float|double|long|String|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+);$/);
      if (declMatch) {
        env[declMatch[1]] = evalSafeExpr(declMatch[2], env);
        continue;
      }

      // Java System.out.println(...)
      const javaPrint = line.match(/^System\.out\.println\((.+)\);$/);
      if (javaPrint) {
        outputLines.push(String(evalSafeExpr(javaPrint[1], env)));
        continue;
      }

      // C++ cout << ... ;
      const coutMatch = line.match(/^cout\s*<<(.+);$/);
      if (coutMatch) {
        const parts = coutMatch[1]
          .split('<<')
          .map((p) => p.trim())
          .filter((p) => p && p !== 'endl' && p !== 'std::endl');
        outputLines.push(parts.map((p) => String(evalSafeExpr(p, env))).join(''));
        continue;
      }

      // C printf("fmt", args...);
      const printfMatch = line.match(/^printf\("([^"]*)"(?:,\s*(.+))?\);$/);
      if (printfMatch) {
        let fmt = printfMatch[1].replace(/\\n/g, '');
        const args = printfMatch[2]
          ? splitTopLevelArgs(printfMatch[2]).map((a) => evalSafeExpr(a, env))
          : [];
        let argIdx = 0;
        fmt = fmt.replace(/%[dfs]/g, () => String(args[argIdx++] ?? ''));
        outputLines.push(fmt);
        continue;
      }

      // Simple bounded for-loop: for (int i = 1; i <= 3; i++) { ... }
      const forHeader = line.match(/^for\s*\(\s*(?:int\s+)?([A-Za-z_]\w*)\s*=\s*(\d+);\s*\1\s*(<=|<)\s*(\d+);\s*\1\+\+\s*\)\s*\{?$/);
      if (forHeader) {
        const [, varName, startStr, cmp, endStr] = forHeader;
        const start = Number(startStr);
        const end = Number(endStr);
        const bodyLines: string[] = [];
        let j = idx + 1;
        while (j < lines.length && !lines[j].trim().startsWith('}')) {
          bodyLines.push(lines[j].trim());
          j += 1;
        }
        for (let val = start; cmp === '<=' ? val <= end : val < end; val += 1) {
          env[varName] = val;
          for (const bl of bodyLines) {
            const pMatch = bl.match(/^printf\("([^"]*)"(?:,\s*(.+))?\);$/);
            if (pMatch) {
              let fmt = pMatch[1].replace(/\\n/g, '');
              const args = pMatch[2] ? splitTopLevelArgs(pMatch[2]).map((a) => evalSafeExpr(a, env)) : [];
              let argIdx = 0;
              fmt = fmt.replace(/%[dfs]/g, () => String(args[argIdx++] ?? ''));
              outputLines.push(fmt);
            }
            const cMatch = bl.match(/^cout\s*<<(.+);$/);
            if (cMatch) {
              const parts = cMatch[1].split('<<').map((p) => p.trim()).filter((p) => p && p !== 'endl');
              outputLines.push(parts.map((p) => String(evalSafeExpr(p, env))).join(''));
            }
            const jMatch = bl.match(/^System\.out\.println\((.+)\);$/);
            if (jMatch) {
              outputLines.push(String(evalSafeExpr(jMatch[1], env)));
            }
          }
        }
        idx = j;
      }
    }

    return {
      ok: true,
      outputLines: outputLines.length ? outputLines : ['Syntax check passed (no printable statements detected).'],
      errors: [],
      executionNotice: `Verified syntax & traced core statements in browser (${language.toUpperCase()} educational simulator — no server-side binary compilation).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      outputLines: [err?.message || 'Unable to trace statement'],
      errors: [{ line: 1, severity: 'error', message: err?.message || 'Syntax/Trace error' }],
    };
  }
}

export function buildSandboxedWebPreviewHtml(files: CodingFile[]): string {
  const htmlFile = files.find((f) => f.language === 'html');
  const cssFile = files.find((f) => f.language === 'css');
  const jsFile = files.find((f) => f.language === 'javascript');

  const htmlBody =
    htmlFile?.content ||
    `<div class="card"><span class="badge">CSS Live Preview</span><h2>NEXORA Coding Studio</h2><p>Style target card element (.card) and .badge.</p></div>`;
  const cssPart = cssFile ? `<style>${cssFile.content}</style>` : '';
  const jsBridge = `<script>
    (function() {
      const send = (level, args) => {
        try {
          window.parent.postMessage({ source: 'nexora-coding-sandbox', level, text: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*');
        } catch(e) {}
      };
      const origLog = console.log;
      const origErr = console.error;
      console.log = function(...args) { send('log', args); origLog.apply(console, args); };
      console.error = function(...args) { send('error', args); origErr.apply(console, args); };
      window.onerror = function(msg, _s, line) { send('error', [msg + ' (line ' + line + ')']); return false; };
    })();
  </script>`;
  const userScript = jsFile ? `<script>${jsFile.content}<\/script>` : '';

  if (htmlBody.toLowerCase().includes('<html')) {
    return htmlBody.replace('</head>', `${cssPart}${jsBridge}</head>`).replace('</body>', `${userScript}</body>`);
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8" />${cssPart}${jsBridge}</head><body>${htmlBody}${userScript}</body></html>`;
}

export function gradeChallengeSubmission(
  language: CodingLanguageId,
  code: string,
  expectedOutputContains: string[]
): { passed: boolean; result: CodingExecutionResult; feedback: string } {
  let result: CodingExecutionResult;
  if (language === 'sql') {
    result = executeSqlScript(code);
  } else if (language === 'python') {
    result = executePythonSubset(code);
  } else if (language === 'c' || language === 'cpp' || language === 'java') {
    result = executeClikeTrace(language, code);
  } else if (language === 'html' || language === 'css') {
    const errors = lintCodeSyntax(language, code);
    const haystack = code.toLowerCase();
    const missing = expectedOutputContains.filter((e) => !haystack.includes(e.toLowerCase()));
    return {
      passed: errors.length === 0 && missing.length === 0,
      result: { ok: errors.length === 0, outputLines: ['HTML/CSS preview ready'], errors },
      feedback:
        missing.length === 0 && errors.length === 0
          ? 'Challenge Passed! Required elements & styles verified.'
          : `Missing expected elements/properties: ${missing.join(', ')}`,
    };
  } else {
    // JavaScript deterministic check via isolated Function sandbox without DOM globals
    const logs: string[] = [];
    try {
      const safeConsole = { log: (...a: any[]) => logs.push(a.map((x) => String(x)).join(' ')) };
      const runner = new Function('console', `"use strict";\n${code}`);
      runner(safeConsole);
      result = { ok: true, outputLines: logs, errors: [] };
    } catch (err: any) {
      result = { ok: false, outputLines: [err?.message || 'JS Error'], errors: [{ line: 1, severity: 'error', message: String(err?.message || err) }] };
    }
  }

  const combined = result.outputLines.join('\n').toLowerCase();
  const missing = expectedOutputContains.filter((token) => !combined.includes(token.toLowerCase()));
  const passed = result.ok && missing.length === 0;
  return {
    passed,
    result,
    feedback: passed
      ? 'Challenge Passed! All expected outputs matched.'
      : `Output did not include expected result(s): ${missing.join(', ')}`,
  };
}
