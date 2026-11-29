import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDisplayName,
  clampDailyStudyGoal,
  recommendTargetExamForGrade,
  normalizeUserSettingsPayload,
  normalizeThemePreference,
  getInitials,
} from './settingsUtils';

test('validateDisplayName rejects empty strings and trims valid names', () => {
  assert.equal(validateDisplayName('   ').valid, false);
  assert.equal(validateDisplayName('a'.repeat(101)).valid, false);

  const ok = validateDisplayName('  Aarav   Sharma  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'Aarav Sharma');
});

test('clampDailyStudyGoal clamps values between 15 and 720 minutes', () => {
  assert.equal(clampDailyStudyGoal(5), 15);
  assert.equal(clampDailyStudyGoal(1200), 720);
  assert.equal(clampDailyStudyGoal(NaN), 120);
  assert.equal(clampDailyStudyGoal(90.6), 91);
});

test('recommendTargetExamForGrade selects ICSE Board for 8-10 and JEE tracks for Foundation/Prep', () => {
  assert.equal(recommendTargetExamForGrade('8'), 'ICSE Board');
  assert.equal(recommendTargetExamForGrade('10'), 'ICSE Board');
  assert.equal(recommendTargetExamForGrade('jee_foundation'), 'JEE Foundation');
  assert.equal(recommendTargetExamForGrade('jee_prep'), 'JEE Advanced');
});

test('normalizeUserSettingsPayload enforces ICSE and rejects empty name', () => {
  assert.throws(() =>
    normalizeUserSettingsPayload({
      name: '',
      grade: '10',
      curriculum: 'ICSE',
      targetExam: 'ICSE Board',
      dailyStudyGoalMinutes: 120,
    })
  );

  const normalized = normalizeUserSettingsPayload({
    name: '  Santosh  Verma ',
    grade: '12',
    curriculum: 'ICSE',
    targetExam: 'JEE Main',
    dailyStudyGoalMinutes: 999,
  });

  assert.deepEqual(normalized, {
    name: 'Santosh Verma',
    grade: 'jee_prep',
    curriculum: 'ICSE',
    targetExam: 'JEE Main',
    dailyStudyGoalMinutes: 720,
  });
});

test('normalizeThemePreference validates light/dark values and honors fallback', () => {
  assert.equal(normalizeThemePreference('dark'), 'dark');
  assert.equal(normalizeThemePreference('light'), 'light');
  assert.equal(normalizeThemePreference(undefined), 'light');
  assert.equal(normalizeThemePreference('sepia', 'dark'), 'dark');
  assert.equal(normalizeThemePreference(null, 'light'), 'light');
});

test('getInitials generates clean 2-character initials', () => {
  assert.equal(getInitials('Shishir Patel'), 'SP');
  assert.equal(getInitials('Nexora'), 'NE');
  assert.equal(getInitials('  '), 'NX');
});
