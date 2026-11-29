import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_SUPER_ADMIN_EMAIL,
  computeSuspensionExpiryMs,
  filterAdminAccounts,
  formatSuspensionRemaining,
  isOwnerSuperAdminEmail,
  isSuspensionExpired,
  mapAccountStatusLabel,
  type AdminAccountRow,
} from './adminUserUtils';

test('Owner Super Admin email protection is strict and case-insensitive', () => {
  assert.equal(isOwnerSuperAdminEmail(OWNER_SUPER_ADMIN_EMAIL), true);
  assert.equal(isOwnerSuperAdminEmail('Vermasantosh15885@gmail.com '), true);
  assert.equal(isOwnerSuperAdminEmail('student@example.com'), false);
  assert.equal(isOwnerSuperAdminEmail(undefined), false);
});

test('Timed suspension computation and expiration check work accurately', () => {
  const now = 1_700_000_000_000;
  const expiry24h = computeSuspensionExpiryMs('24h', now);
  assert.equal(expiry24h, now + 24 * 60 * 60 * 1000);
  assert.equal(computeSuspensionExpiryMs('permanent', now), null);

  assert.equal(isSuspensionExpired('suspended', expiry24h, now + 1000), false);
  assert.equal(isSuspensionExpired('suspended', expiry24h, (expiry24h as number) + 1), true);
  assert.equal(isSuspensionExpired('suspended', null, now + 999999), false);
  assert.equal(isSuspensionExpired('active', now - 5000, now), false);
  assert.ok(formatSuspensionRemaining(expiry24h, now).includes('hour'));
  assert.ok(formatSuspensionRemaining(null, now).includes('Permanent'));
});

test('filterAdminAccounts filters by search query (name/email/uid) and account status', () => {
  const rows: AdminAccountRow[] = [
    {
      id: 'uid_owner_1',
      name: 'Santosh Verma',
      email: OWNER_SUPER_ADMIN_EMAIL,
      grade: '10',
      role: 'super_admin',
      accountStatus: 'active',
      status: mapAccountStatusLabel('active'),
      testsTaken: 10,
      xp: 9000,
    },
    {
      id: 'uid_stu_2',
      name: 'Aarav Sharma',
      email: 'aarav@school.in',
      grade: '9',
      role: 'student',
      accountStatus: 'suspended',
      status: mapAccountStatusLabel('suspended'),
      testsTaken: 4,
      xp: 650,
    },
    {
      id: 'uid_stu_3',
      name: 'Priya Singh',
      email: 'priya@school.in',
      grade: '10',
      role: 'student',
      accountStatus: 'removed',
      status: mapAccountStatusLabel('removed'),
      testsTaken: 2,
      xp: 200,
    },
  ];

  assert.equal(filterAdminAccounts(rows, { searchQuery: '', statusFilter: 'all' }).length, 3);
  assert.equal(filterAdminAccounts(rows, { searchQuery: '', statusFilter: 'suspended' }).length, 1);
  assert.equal(filterAdminAccounts(rows, { searchQuery: 'uid_stu_3', statusFilter: 'all' })[0].name, 'Priya Singh');
  assert.equal(filterAdminAccounts(rows, { searchQuery: 'aarav', statusFilter: 'active' }).length, 0);
});
