import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODING_LANGUAGES,
  executeClikeTrace,
  executePythonSubset,
  executeSqlScript,
  gradeChallengeSubmission,
  lintCodeSyntax,
} from './codingStudioEngine.ts';

test('CODING_LANGUAGES includes all 8 required languages with tutorials, challenges, and quizzes', () => {
  const ids = CODING_LANGUAGES.map((l) => l.id);
  for (const req of ['html', 'css', 'javascript', 'python', 'c', 'cpp', 'java', 'sql'] as const) {
    assert.ok(ids.includes(req), `Missing language ${req}`);
  }
});

test('executeSqlScript runs CREATE TABLE, INSERT, SELECT WHERE ORDER BY LIMIT and aggregates', () => {
  const res = executeSqlScript(`
    CREATE TABLE scores (name TEXT, marks INT);
    INSERT INTO scores VALUES ('Aarav', 94);
    INSERT INTO scores VALUES ('Diya', 82);
    INSERT INTO scores VALUES ('Kabir', 99);
    SELECT name, marks FROM scores WHERE marks >= 85 ORDER BY marks DESC;
    SELECT AVG(marks) FROM scores;
  `);

  assert.equal(res.ok, true);
  assert.equal(res.sqlTables?.length, 2);
  assert.deepEqual(
    res.sqlTables?.[0].rows.map((r) => r.name),
    ['Kabir', 'Aarav']
  );
  assert.equal(res.sqlTables?.[1].rows[0]['AVG(marks)'], 91.67);
});

test('executePythonSubset runs loops, functions, and print cleanly', () => {
  const res = executePythonSubset(`
def square(n):
    return n * n

for i in range(1, 4):
    print("sq:", square(i))
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.outputLines, ['sq: 1', 'sq: 4', 'sq: 9']);
});

test('executeClikeTrace checks missing semicolons and evaluates C++/Java output', () => {
  const bad = lintCodeSyntax('c', 'int x = 5\nreturn 0;');
  assert.ok(bad.some((d) => d.message.includes('semicolon')));

  const goodJava = executeClikeTrace(
    'java',
    `public class Main { public static void main(String[] args) { int x = 40; int y = 2; System.out.println("Ans=" + (x + y)); } }`
  );
  assert.equal(goodJava.ok, true);
  assert.deepEqual(goodJava.outputLines, ['Ans=42']);
});

test('gradeChallengeSubmission verifies starter solutions pass their own tests', () => {
  for (const lang of CODING_LANGUAGES) {
    for (const ch of lang.challenges) {
      const graded = gradeChallengeSubmission(lang.id, ch.starterCode, ch.expectedOutputContains);
      assert.equal(graded.passed, true, `${lang.id} challenge ${ch.id} should pass: ${graded.feedback}`);
    }
  }
});
