import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAcademicLevel,
  classifyQuestionStyle,
  buildAdaptiveChatSystemPrompt,
} from './chatPromptBuilder';

test('normalizeAcademicLevel maps Class 8-10 and JEE tracks accurately', () => {
  assert.equal(normalizeAcademicLevel('8'), '8');
  assert.equal(normalizeAcademicLevel('Class 9'), '9');
  assert.equal(normalizeAcademicLevel('10'), '10');
  assert.equal(normalizeAcademicLevel('JEE Foundation'), 'jee_foundation');
  assert.equal(normalizeAcademicLevel('jee_prep'), 'jee_prep');
  assert.equal(normalizeAcademicLevel('12'), '12');
  assert.equal(normalizeAcademicLevel('Class 6'), '6');
});

test('classifyQuestionStyle distinguishes trivial queries from numericals and theory', () => {
  assert.equal(classifyQuestionStyle('If x = 3, find x.'), 'trivial_direct');
  assert.equal(classifyQuestionStyle('What is 12 + 15?'), 'trivial_direct');
  assert.equal(classifyQuestionStyle('Solve 2x + 4 = 10'), 'short_calculation');
  assert.equal(
    classifyQuestionStyle('Calculate the pressure when a force of 60 N acts on 0.5 m^2 area.'),
    'numerical'
  );
  assert.equal(classifyQuestionStyle('Explain dispersion of light through a prism.'), 'theory');
});

test('buildAdaptiveChatSystemPrompt enforces direct-answer-first for trivial prompts and strict Class 8 isolation', () => {
  const prompt = buildAdaptiveChatSystemPrompt({
    message: 'If x = 3, find x.',
    academicLevel: '8',
    subject: 'Mathematics',
    chapter: 'Linear Equations',
  });

  assert.match(prompt, /Class 8 \(Middle school ICSE\/CBSE\/Foundation curriculum/);
  assert.match(prompt, /DIRECT FINAL ANSWER in the very first line/);
  assert.match(prompt, /DO NOT add "Given Data"/);
  assert.match(prompt, /Do not reference CBSE or State Board/);
});

test('buildAdaptiveChatSystemPrompt supports all core subjects including History, Geography, Hindi, CS, and enforces unlimited helpful solving', () => {
  const subjects = ['history', 'geography', 'hindi', 'english', 'computer_science', 'biology'];
  for (const subj of subjects) {
    const prompt = buildAdaptiveChatSystemPrompt({
      message: 'Explain key concepts with clear examples.',
      academicLevel: '10',
      subject: subj,
    });
    assert.match(prompt, /ALWAYS ANSWER HELPFULLY & COMPLETELY/);
    assert.match(prompt, /Never claim a question is unanswerable/);
  }
});
