import test from 'node:test';
import assert from 'node:assert/strict';
import { SUBJECTS, CHAPTERS_DATA } from '../data/mockData.ts';
import { CURATED_QUESTION_BANK } from '../data/questionBank.ts';
import {
  CANONICAL_SUBJECT_IDS,
  filterAdminResourcesByClassAndSubject,
  getCanonicalSubjects,
  getChaptersForClassAndSubject,
  matchesSubjectFilter,
  normalizeSubjectId,
  validateRegistrationForm,
} from './academicUtils.ts';
import { selectDynamicQuizQuestions } from './quizEngine.ts';
import {
  clampPanOffset,
  clampZoom,
  computeZoomStep,
  getPinchDistance,
  toggleDoubleClickZoom,
} from './imageZoomUtils.ts';

test('all 9 official ICSE subjects are configured across Class 8, Class 9 & Class 10 portals', () => {
  const canonical = getCanonicalSubjects(SUBJECTS);
  assert.equal(canonical.length, 9);
  assert.deepEqual(
    canonical.map((s) => s.id),
    [...CANONICAL_SUBJECT_IDS]
  );

  for (const classLevel of ['8', '9', '10']) {
    for (const subjectId of CANONICAL_SUBJECT_IDS) {
      const chapters = getChaptersForClassAndSubject(CHAPTERS_DATA, classLevel, subjectId);
      assert.ok(
        chapters.length >= 1,
        `Missing CISCE chapters for Class ${classLevel} subject ${subjectId}`
      );
      const qResult = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], {
        count: 5,
        level: classLevel as '8' | '9' | '10',
        subjectId,
      });
      assert.ok(
        qResult.questions.length >= 1 &&
          qResult.questions.every(
            (q) => q.classLevel === classLevel && matchesSubjectFilter(q.subjectId, subjectId)
          ),
        `Quiz failed strict isolation for Class ${classLevel} subject ${subjectId}`
      );
    }
  }
});

test('selectDynamicQuizQuestions never pulls other subjects when specific subject has fewer than count questions', () => {
  const result = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], {
    count: 10,
    level: '9',
    subjectId: 'geography',
  });
  assert.ok(result.questions.length >= 1);
  assert.ok(result.questions.length < 10);
  assert.equal(result.insufficientForFilter, true);
  assert.ok(
    result.questions.every((q) => q.classLevel === '9' && q.subjectId === 'geography'),
    'Geography quiz must never mix in non-geography questions'
  );
});

test('selectDynamicQuizQuestions filters strictly by chapter when chapter is selected', () => {
  const result = selectDynamicQuizQuestions(CURATED_QUESTION_BANK, [], {
    count: 5,
    level: '8',
    subjectId: 'physics',
    chapter: 'Sound',
  });
  assert.ok(result.questions.length >= 1);
  assert.ok(result.questions.every((q) => q.chapterTitle === 'Sound' && q.subjectId === 'physics'));
});

test('filterAdminResourcesByClassAndSubject prevents untagged wildcard leakage across classes and subjects', () => {
  const resources = [
    { id: '1', title: 'Class 8 Sound', classLevel: '8', subjectId: 'physics', chapter: 'Sound', isPublished: true },
    { id: '2', title: 'Class 9 Laws of Motion', classLevel: '9', subjectId: 'physics', chapter: 'Laws of Motion', isPublished: true },
    { id: '3', title: 'Class 8 Periodic', classLevel: '8', subjectId: 'chemistry', isPublished: true },
    { id: '4', title: 'Untagged Image', isPublished: true },
    { id: '5', title: 'Unpublished C8 Physics', classLevel: '8', subjectId: 'physics', isPublished: false },
  ];

  const c8Phy = filterAdminResourcesByClassAndSubject(resources, {
    classLevel: '8',
    subjectId: 'physics',
  });
  assert.deepEqual(
    c8Phy.map((r) => r.id),
    ['1']
  );

  const c9Phy = filterAdminResourcesByClassAndSubject(resources, {
    classLevel: '9',
    subjectId: 'physics',
  });
  assert.deepEqual(
    c9Phy.map((r) => r.id),
    ['2']
  );
});

test('normalizeSubjectId maps legacy English and Computer aliases cleanly', () => {
  assert.equal(normalizeSubjectId('english'), 'english');
  assert.equal(normalizeSubjectId('english_language'), 'english');
  assert.equal(normalizeSubjectId('english_literature'), 'english');
  assert.equal(normalizeSubjectId('computer_applications'), 'computer_science');
  assert.equal(matchesSubjectFilter('english_language', 'english'), true);
  assert.equal(matchesSubjectFilter('english_literature', 'english'), true);
  assert.equal(matchesSubjectFilter('english', 'hindi'), false);
});

test('imageZoomUtils clamps zoom, steps, double-click toggles, pan bounds, and pinch distance', () => {
  assert.equal(clampZoom(10), 4);
  assert.equal(clampZoom(0.1), 0.5);
  assert.equal(computeZoomStep(1.0, 0.25), 1.25);
  assert.equal(toggleDoubleClickZoom(1.0), 2.25);
  assert.equal(toggleDoubleClickZoom(2.25), 1.0);
  assert.deepEqual(clampPanOffset({ x: 9999, y: -9999 }, 1.0, 800, 600), { x: 0, y: 0 });
  const panned = clampPanOffset({ x: 5000, y: -5000 }, 2.0, 800, 600);
  assert.ok(panned.x < 5000 && panned.y > -5000);
  assert.equal(getPinchDistance({ clientX: 0, clientY: 0 }, { clientX: 3, clientY: 4 }), 5);
});

test('validateRegistrationForm validates student name and enforces ICSE board', () => {
  const bad = validateRegistrationForm({ name: 'A', grade: '9' });
  assert.equal(bad.valid, false);

  const ok = validateRegistrationForm({ name: '  Aarav   Sharma ', grade: '9' });
  assert.equal(ok.valid, true);
  assert.equal(ok.name, 'Aarav Sharma');
  assert.equal(ok.grade, '9');
  assert.equal(ok.curriculum, 'ICSE');
});
