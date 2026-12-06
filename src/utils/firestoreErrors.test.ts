import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPermissionFirestoreError,
  isTransientTargetCollisionError,
} from './firestoreErrors.ts';

describe('firestoreErrors classifiers', () => {
  it('identifies permission-denied and unauthenticated errors accurately', () => {
    assert.equal(
      isPermissionFirestoreError({
        code: 'permission-denied',
        message: 'Missing or insufficient permissions.',
      }),
      true
    );
    assert.equal(
      isPermissionFirestoreError(new Error('7 PERMISSION_DENIED: Missing or insufficient permissions')),
      true
    );
    assert.equal(isPermissionFirestoreError({ code: 'unauthenticated', message: 'Auth required' }), true);
    assert.equal(
      isPermissionFirestoreError(new Error('Target ID already exists: 1058')),
      false
    );
  });

  it('identifies Firestore watch Target ID collision errors cleanly', () => {
    assert.equal(
      isTransientTargetCollisionError(new Error('Target ID already exists: 1058')),
      true
    );
    assert.equal(
      isTransientTargetCollisionError({
        code: 'already-exists',
        message: 'Target ID already exists: 1060',
      }),
      true
    );
    assert.equal(
      isTransientTargetCollisionError(new Error('Missing or insufficient permissions.')),
      false
    );
  });
});
