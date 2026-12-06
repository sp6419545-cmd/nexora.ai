import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapFirebaseAuthErrorMessage,
  validateEmailAddress,
  validateEmailRegistrationInput,
  validatePasswordStrength,
} from './authValidation.ts';

test('validateEmailAddress validates normal and invalid emails', () => {
  assert.equal(validateEmailAddress('Scholar@Nexora.edu').valid, true);
  assert.equal(validateEmailAddress('Scholar@Nexora.edu').email, 'scholar@nexora.edu');
  assert.equal(validateEmailAddress('').valid, false);
  assert.equal(validateEmailAddress('bad-email').valid, false);
});

test('validatePasswordStrength enforces minimum length', () => {
  assert.equal(validatePasswordStrength('12345').valid, false);
  assert.equal(validatePasswordStrength('123456').valid, true);
});

test('validateEmailRegistrationInput checks name, email, password, and confirmation match', () => {
  const mismatch = validateEmailRegistrationInput({
    name: 'Aarav',
    email: 'aarav@example.com',
    password: 'password123',
    confirmPassword: 'password456',
  });
  assert.equal(mismatch.valid, false);
  assert.ok(mismatch.error?.includes('match'));

  const valid = validateEmailRegistrationInput({
    name: '  Aarav   Sharma  ',
    email: 'Aarav@Example.com ',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.name, 'Aarav Sharma');
  assert.equal(valid.email, 'aarav@example.com');
});

test('mapFirebaseAuthErrorMessage provides clear actionable messages', () => {
  assert.ok(
    mapFirebaseAuthErrorMessage({ code: 'auth/operation-not-allowed' }).includes('Firebase Console')
  );
  assert.ok(
    mapFirebaseAuthErrorMessage({ code: 'auth/invalid-credential' }).includes('Incorrect email or password')
  );
  assert.ok(
    mapFirebaseAuthErrorMessage({ code: 'auth/email-already-in-use' }).includes('already exists')
  );
});
