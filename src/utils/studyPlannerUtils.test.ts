import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiSchedulePrompt,
  buildFallbackStudySchedule,
  normalizeSubjectId,
  parseAiStudySchedule,
} from './studyPlannerUtils';

describe('studyPlannerUtils', () => {
  it('normalizes varied subject labels into canonical SubjectId values', () => {
    assert.equal(normalizeSubjectId('Physics'), 'physics');
    assert.equal(normalizeSubjectId('Organic Chemistry'), 'chemistry');
    assert.equal(normalizeSubjectId('Maths / Calculus'), 'mathematics');
    assert.equal(normalizeSubjectId('Java & OOP'), 'computer_science');
    assert.equal(normalizeSubjectId('English Literature'), 'english');
  });

  it('parses fenced JSON study schedules cleanly', () => {
    const raw = `Here is your plan:\n\`\`\`json
[
  {
    "timeSlot": "05:00 PM - 06:15 PM",
    "title": "Electrostatics Gauss Law derivations",
    "subjectId": "physics",
    "durationMinutes": 75,
    "priority": "high",
    "focusType": "Concept Study"
  },
  {
    "timeSlot": "06:30 PM - 07:30 PM",
    "title": "Solve 20 Definite Integration problems",
    "subjectId": "mathematics",
    "durationMinutes": 60,
    "priority": "medium",
    "focusType": "Numerical Practice"
  }
]
\`\`\``;
    const res = parseAiStudySchedule(raw, {
      examTarget: 'JEE Main & Adv',
      dailyHours: 4,
      focusSubjects: ['physics', 'mathematics'],
    });
    assert.equal(res.usedStructuredParse, true);
    assert.equal(res.blocks.length, 2);
    assert.equal(res.blocks[0].subjectId, 'physics');
    assert.equal(res.blocks[0].durationMinutes, 75);
    assert.equal(res.blocks[1].subjectId, 'mathematics');
  });

  it('builds deterministic balanced fallback blocks when raw output is empty or unparseable', () => {
    const req = {
      examTarget: 'ICSE Board' as const,
      dailyHours: 3,
      focusSubjects: ['chemistry', 'biology'] as ('chemistry' | 'biology')[],
      customNote: 'Organic nomenclature',
    };
    const prompt = buildAiSchedulePrompt(req);
    assert.ok(prompt.includes('ICSE Board'));
    assert.ok(prompt.includes('Organic nomenclature'));

    const res = parseAiStudySchedule('', req);
    assert.equal(res.usedStructuredParse, false);
    assert.ok(res.blocks.length >= 3);
    assert.equal(res.blocks[0].subjectId, 'chemistry');
    assert.ok(res.blocks[0].title.includes('Organic nomenclature'));

    const directFallback = buildFallbackStudySchedule(req);
    assert.equal(directFallback.length, res.blocks.length);
  });
});
