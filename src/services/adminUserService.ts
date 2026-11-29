/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AdminAuditLogRecord } from '../types';
import {
  SuspensionDurationPreset,
  computeSuspensionExpiryMs,
  isOwnerSuperAdminEmail,
} from '../utils/adminUserUtils';

const ADMIN_LOGS_COLLECTION = 'adminLogs';

export async function recordAdminAuditLog(params: {
  action: string;
  category?: AdminAuditLogRecord['category'];
  targetUid?: string;
  targetName?: string;
  targetEmail?: string;
  reason?: string;
  adminUid: string;
  adminEmail: string;
}): Promise<AdminAuditLogRecord | null> {
  const id = `alog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const payload: AdminAuditLogRecord = {
    id,
    action: params.action.trim().slice(0, 220),
    category: params.category || 'system',
    ...(params.targetUid ? { targetUid: params.targetUid.slice(0, 128) } : {}),
    ...(params.targetName ? { targetName: params.targetName.slice(0, 100) } : {}),
    ...(params.targetEmail ? { targetEmail: params.targetEmail.slice(0, 120) } : {}),
    ...(params.reason ? { reason: params.reason.trim().slice(0, 400) } : {}),
    adminUid: (params.adminUid || 'admin').slice(0, 128),
    adminEmail: (params.adminEmail || 'vermasantosh15885@gmail.com').slice(0, 120),
    timestamp: nowIso,
    timestampMs: Date.now(),
  };

  try {
    await setDoc(doc(db, ADMIN_LOGS_COLLECTION, id), payload);
    return payload;
  } catch (err) {
    console.warn('Unable to persist admin audit log:', err);
    return null;
  }
}

export function subscribeAdminAuditLogs(
  callback: (logs: AdminAuditLogRecord[]) => void
): () => void {
  const q = query(
    collection(db, ADMIN_LOGS_COLLECTION),
    orderBy('timestampMs', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({
          ...(d.data() as AdminAuditLogRecord),
          id: d.id,
        }))
      );
    },
    (err) => {
      console.warn('Admin audit logs listener warning:', err);
      callback([]);
    }
  );
}

export async function suspendUserAccountAdmin(
  targetUid: string,
  options: {
    reason: string;
    durationPreset: SuspensionDurationPreset;
    adminUid: string;
    adminEmail: string;
    targetName?: string;
    targetEmail?: string;
  }
): Promise<number | null> {
  if (isOwnerSuperAdminEmail(options.targetEmail)) {
    throw new Error('Cannot suspend the Owner Super Admin account.');
  }
  const cleanReason = options.reason.trim().slice(0, 500) || 'Administrative policy suspension';
  const suspendedUntilMs = computeSuspensionExpiryMs(options.durationPreset);
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'users', targetUid), {
      accountStatus: 'suspended',
      suspensionReason: cleanReason,
      suspendedUntilMs,
      suspendedAt: nowIso,
      lastActiveAt: nowIso,
      lastActiveAtMs: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }

  await recordAdminAuditLog({
    action: `Suspended account (${options.durationPreset}): ${options.targetEmail || options.targetName || targetUid}`,
    category: 'users',
    targetUid,
    targetName: options.targetName,
    targetEmail: options.targetEmail,
    reason: cleanReason,
    adminUid: options.adminUid,
    adminEmail: options.adminEmail,
  });

  return suspendedUntilMs;
}

export async function softRemoveUserAccountAdmin(
  targetUid: string,
  options: {
    reason: string;
    adminUid: string;
    adminEmail: string;
    targetName?: string;
    targetEmail?: string;
  }
): Promise<void> {
  if (isOwnerSuperAdminEmail(options.targetEmail)) {
    throw new Error('Cannot remove the Owner Super Admin account.');
  }
  const cleanReason = options.reason.trim().slice(0, 500) || 'Account deactivated/removed by administrator';
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'users', targetUid), {
      accountStatus: 'removed',
      suspensionReason: cleanReason,
      suspendedUntilMs: null,
      removedAt: nowIso,
      removedAtMs: Date.now(),
      lastActiveAt: nowIso,
      lastActiveAtMs: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }

  await recordAdminAuditLog({
    action: `Removed (soft-archived) account: ${options.targetEmail || options.targetName || targetUid}`,
    category: 'users',
    targetUid,
    targetName: options.targetName,
    targetEmail: options.targetEmail,
    reason: cleanReason,
    adminUid: options.adminUid,
    adminEmail: options.adminEmail,
  });
}

export async function restoreUserAccountAdmin(
  targetUid: string,
  options: {
    reason?: string;
    adminUid: string;
    adminEmail: string;
    targetName?: string;
    targetEmail?: string;
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      accountStatus: 'active',
      suspensionReason: '',
      suspendedUntilMs: null,
      restoredAt: nowIso,
      lastActiveAt: nowIso,
      lastActiveAtMs: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }

  await recordAdminAuditLog({
    action: `Restored active status: ${options.targetEmail || options.targetName || targetUid}`,
    category: 'users',
    targetUid,
    targetName: options.targetName,
    targetEmail: options.targetEmail,
    reason: options.reason || 'Account reinstated by administrator',
    adminUid: options.adminUid,
    adminEmail: options.adminEmail,
  });
}

const USER_SUBCOLLECTIONS_TO_PURGE = [
  'studyTasks',
  'studySessions',
  'quizAttempts',
  'xpEvents',
  'xpTransactions',
  'inventory',
  'friends',
  'blockedUsers',
  'studioVideos',
] as const;

export async function permanentlyDeleteUserAccountAdmin(
  targetUid: string,
  options: {
    reason: string;
    adminUid: string;
    adminEmail: string;
    targetName?: string;
    targetEmail?: string;
  }
): Promise<{ deletedSubDocs: number }> {
  if (isOwnerSuperAdminEmail(options.targetEmail)) {
    throw new Error('Cannot permanently delete the Owner Super Admin account.');
  }
  const cleanReason = options.reason.trim().slice(0, 500) || 'Permanent account deletion by administrator';
  let deletedSubDocs = 0;

  // Delete subcollections cleanly
  for (const subName of USER_SUBCOLLECTIONS_TO_PURGE) {
    try {
      const subSnap = await getDocs(collection(db, 'users', targetUid, subName));
      for (const docSnap of subSnap.docs) {
        await deleteDoc(doc(db, 'users', targetUid, subName, docSnap.id));
        deletedSubDocs += 1;
      }
    } catch (err) {
      console.warn(`Cleanup warning for users/${targetUid}/${subName}:`, err);
    }
  }

  // Delete public leaderboard and peer directory projections
  try {
    await deleteDoc(doc(db, 'leaderboard', targetUid));
  } catch {
    // ignore if absent
  }
  try {
    await deleteDoc(doc(db, 'userDirectory', targetUid));
  } catch {
    // ignore if absent
  }

  // Finally delete the primary user document
  try {
    await deleteDoc(doc(db, 'users', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${targetUid}`);
  }

  await recordAdminAuditLog({
    action: `Permanently deleted user & ${deletedSubDocs} associated records: ${options.targetEmail || options.targetName || targetUid}`,
    category: 'users',
    targetUid,
    targetName: options.targetName,
    targetEmail: options.targetEmail,
    reason: cleanReason,
    adminUid: options.adminUid,
    adminEmail: options.adminEmail,
  });

  return { deletedSubDocs };
}
