import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessClassTrack,
  filterResourcesByClassAccess,
  formatPortalTrackDisplayName,
  getVisibleTracksForUser,
  isDirectAdminRoute,
  NAXORA_JEE_SECTIONS,
  normalizeStudentSchoolClass,
  resolveEffectiveClassForUser,
} from './classPortalUtils';

const SAMPLE_MATERIALS = [
  { id: 'm8', title: 'Class 8 Force Notes', classLevel: '8', isPublished: true },
  { id: 'm9', title: 'Class 9 Motion Notes', classLevel: '9', isPublished: true },
  { id: 'm10', title: 'Class 10 Electricity Notes', classLevel: '10', isPublished: true },
  { id: 'm10_draft', title: 'Class 10 Unpublished Draft', classLevel: '10', isPublished: false },
  { id: 'm_jf', title: 'JEE Foundation Olympiad Pack', classLevel: 'jee_foundation', isPublished: true },
  { id: 'm_jp', title: 'JEE Main & Advanced Rotational Mechanics', classLevel: 'jee_prep', isPublished: true },
];

test('TEST 3 & 4: Class 8 student sees ONLY Class 8 + NAXORA JEE and never Class 9 or Class 10', () => {
  const ctx = { isAdmin: false, userGrade: '8' };

  assert.deepEqual(getVisibleTracksForUser(ctx), ['8', 'jee']);
  assert.equal(canAccessClassTrack('8', ctx), true);
  assert.equal(canAccessClassTrack('jee', ctx), true);
  assert.equal(canAccessClassTrack('jee_foundation', ctx), true);
  assert.equal(canAccessClassTrack('jee_prep', ctx), true);
  assert.equal(canAccessClassTrack('9', ctx), false);
  assert.equal(canAccessClassTrack('10', ctx), false);

  // Even if someone forces selectedClassFilter to '9' or '10', student isolation blocks cross-class resources
  const c8Default = filterResourcesByClassAccess(SAMPLE_MATERIALS, { ...ctx, selectedClassFilter: '8' });
  assert.deepEqual(c8Default.map((m) => m.id), ['m8']);

  const c8AttemptC9 = filterResourcesByClassAccess(SAMPLE_MATERIALS, { ...ctx, selectedClassFilter: '9' });
  assert.deepEqual(c8AttemptC9.map((m) => m.id), ['m8']);

  const c8All = filterResourcesByClassAccess(SAMPLE_MATERIALS, { ...ctx, selectedClassFilter: 'all' });
  assert.deepEqual(c8All.map((m) => m.id), ['m8', 'm_jf', 'm_jp']);
});

test('TEST 4: Class 9 and Class 10 students are strictly isolated to their own class + NAXORA JEE', () => {
  const ctx9 = { isAdmin: false, userGrade: '9' };
  assert.deepEqual(getVisibleTracksForUser(ctx9), ['9', 'jee']);
  assert.equal(resolveEffectiveClassForUser('10', ctx9), '9');
  assert.deepEqual(
    filterResourcesByClassAccess(SAMPLE_MATERIALS, { ...ctx9, selectedClassFilter: 'all' }).map((m) => m.id),
    ['m9', 'm_jf', 'm_jp']
  );

  const ctx10 = { isAdmin: false, userGrade: '10' };
  assert.deepEqual(getVisibleTracksForUser(ctx10), ['10', 'jee']);
  assert.equal(resolveEffectiveClassForUser('8', ctx10), '10');
  assert.deepEqual(
    filterResourcesByClassAccess(SAMPLE_MATERIALS, { ...ctx10, selectedClassFilter: 'all' }).map((m) => m.id),
    ['m10', 'm_jf', 'm_jp']
  );
});

test('TEST 5: Changing student class switches visible portal cleanly without cross-class mixing', () => {
  const before = filterResourcesByClassAccess(SAMPLE_MATERIALS, {
    isAdmin: false,
    userGrade: '8',
    selectedClassFilter: '8',
  });
  assert.deepEqual(before.map((m) => m.id), ['m8']);

  // After student changes class from 8 -> 10 in Profile/Settings
  const after = filterResourcesByClassAccess(SAMPLE_MATERIALS, {
    isAdmin: false,
    userGrade: '10',
    selectedClassFilter: '10',
  });
  assert.deepEqual(after.map((m) => m.id), ['m10']);
});

test('TEST 6: Unified NAXORA JEE includes all 11 required sections and merges Foundation & Preparation resources', () => {
  assert.equal(NAXORA_JEE_SECTIONS.length, 11);
  assert.deepEqual([...NAXORA_JEE_SECTIONS], [
    'JEE Foundation',
    'JEE Preparation',
    'JEE Main',
    'JEE Advanced',
    'Physics',
    'Chemistry',
    'Mathematics',
    'Practice Questions',
    'Mock Tests',
    'Study Materials',
    'Performance Tracking',
  ]);
  assert.equal(formatPortalTrackDisplayName('jee'), 'NAXORA JEE');
  assert.equal(formatPortalTrackDisplayName('jee_foundation'), 'NAXORA JEE');
  assert.equal(formatPortalTrackDisplayName('jee_prep'), 'NAXORA JEE');

  for (const cls of ['8', '9', '10'] as const) {
    const jeeDocs = filterResourcesByClassAccess(SAMPLE_MATERIALS, {
      isAdmin: false,
      userGrade: cls,
      selectedClassFilter: 'jee',
    });
    assert.deepEqual(jeeDocs.map((m) => m.id), ['m_jf', 'm_jp']);
  }
});

test('TEST 8: Admin sees all school classes + NAXORA JEE and direct /admin route detection works reliably', () => {
  const adminCtx = { isAdmin: true, userGrade: '10' };
  assert.deepEqual(getVisibleTracksForUser(adminCtx), ['8', '9', '10', 'jee']);
  assert.equal(canAccessClassTrack('8', adminCtx), true);
  assert.equal(canAccessClassTrack('9', adminCtx), true);
  assert.equal(canAccessClassTrack('10', adminCtx), true);
  assert.equal(canAccessClassTrack('jee', adminCtx), true);

  const adminAll = filterResourcesByClassAccess(SAMPLE_MATERIALS, {
    ...adminCtx,
    selectedClassFilter: 'all',
    includeUnpublished: true,
  });
  assert.equal(adminAll.length, SAMPLE_MATERIALS.length);

  assert.equal(isDirectAdminRoute('/admin', ''), true);
  assert.equal(isDirectAdminRoute('/admin/store', ''), true);
  assert.equal(isDirectAdminRoute('/', '?view=admin'), true);
  assert.equal(isDirectAdminRoute('/', '', '#admin'), true);
  assert.equal(isDirectAdminRoute('/', '', '#/admin/dashboard'), true);
  assert.equal(isDirectAdminRoute('/', '?autostart=1', ''), false);
  assert.equal(normalizeStudentSchoolClass('jee_prep', '8'), '8');
});
