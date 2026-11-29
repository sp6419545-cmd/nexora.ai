import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeUserProfile, formatAuthErrorMessage, isAuthorizedAdmin } from './authUtils.ts';

test('sanitizeUserProfile defaults correctly to ICSE curriculum for first-time Google sign-ins', () => {
  const profile = sanitizeUserProfile({
    uid: 'fb-user-12345',
    name: 'Santosh Verma',
    email: 'vermasantosh15885@gmail.com',
    photoURL: 'https://lh3.googleusercontent.com/photo.jpg',
  });

  assert.equal(profile.uid, 'fb-user-12345');
  assert.equal(profile.name, 'Santosh Verma');
  assert.equal(profile.email, 'vermasantosh15885@gmail.com');
  assert.equal(profile.role, 'student');
  assert.equal(profile.grade, '10');
  assert.equal(profile.curriculum, 'ICSE');
  assert.equal(profile.targetExam, 'JEE Foundation');
  assert.equal(profile.xp, 0);
});

test('sanitizeUserProfile normalizes legacy CBSE values strictly to ICSE', () => {
  const profile = sanitizeUserProfile({
    uid: 'fb-user-999',
    grade: '8',
    curriculum: 'CBSE',
    targetExam: 'Board Exams',
    role: 'student',
  });
  assert.equal(profile.curriculum, 'ICSE');
  assert.equal(profile.targetExam, 'ICSE Board');
});

test('formatAuthErrorMessage formats common Firebase error codes into friendly UI notices', () => {
  const msgPopupClosed = formatAuthErrorMessage('auth/popup-closed-by-user');
  assert.match(msgPopupClosed, /Sign-in cancelled/);

  const msgPopupBlocked = formatAuthErrorMessage('auth/popup-blocked');
  assert.match(msgPopupBlocked, /Pop-up blocked/);

  const msgNetwork = formatAuthErrorMessage('auth/network-request-failed');
  assert.match(msgNetwork, /Network connectivity error/);
});

test('isAuthorizedAdmin grants access strictly to the verified owner account', () => {
  assert.equal(isAuthorizedAdmin('vermasantosh15885@gmail.com', true, true), true);
  assert.equal(isAuthorizedAdmin('VermaSantosh15885@gmail.com', true, true), true);
  assert.equal(isAuthorizedAdmin('vermasantosh15885@gmail.com', false, true), false);
  assert.equal(isAuthorizedAdmin('vermasantosh15885@gmail.com', true, false), false);
  assert.equal(isAuthorizedAdmin('randomstudent@gmail.com', true, true), false);
  assert.equal(isAuthorizedAdmin(null, true, true), false);
});
