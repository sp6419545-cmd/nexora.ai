/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { GameBehaviorReport } from '../types';

const GAME_REPORTS_COLLECTION = 'gameReports';

export async function submitGameBehaviorReport(params: {
  gameType: 'chess' | 'racing' | 'carrom';
  roomId: string;
  roomCode?: string;
  reporterUid: string;
  reporterName: string;
  reportedUid: string;
  reportedName: string;
  reason: string;
}): Promise<GameBehaviorReport> {
  const reportId = `grep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const payload: GameBehaviorReport = {
    id: reportId,
    gameType: params.gameType,
    roomId: params.roomId.slice(0, 128),
    roomCode: (params.roomCode || '').slice(0, 24),
    reporterUid: params.reporterUid,
    reporterName: (params.reporterName || 'Student').slice(0, 100),
    reportedUid: params.reportedUid,
    reportedName: (params.reportedName || 'Opponent').slice(0, 100),
    reason: params.reason.trim().slice(0, 500) || 'Unsportsmanlike behavior',
    status: 'open',
    createdAt: nowIso,
    createdAtMs: Date.now(),
  };

  try {
    await setDoc(doc(db, GAME_REPORTS_COLLECTION, reportId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${GAME_REPORTS_COLLECTION}/${reportId}`);
  }
}

export function subscribeGameReportsAdmin(
  callback: (reports: GameBehaviorReport[]) => void
): () => void {
  const q = query(
    collection(db, GAME_REPORTS_COLLECTION),
    orderBy('createdAtMs', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({
          ...(d.data() as GameBehaviorReport),
          id: d.id,
        }))
      );
    },
    (err) => {
      console.warn('Game behavior reports listener warning:', err);
      callback([]);
    }
  );
}

export async function updateGameReportStatusAdmin(
  reportId: string,
  status: 'open' | 'resolved' | 'dismissed',
  resolvedByEmail?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, GAME_REPORTS_COLLECTION, reportId), {
      status,
      ...(status !== 'open'
        ? {
            resolvedAt: new Date().toISOString(),
            resolvedBy: (resolvedByEmail || 'Admin').slice(0, 120),
          }
        : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${GAME_REPORTS_COLLECTION}/${reportId}`);
  }
}

export async function setUserAccountSuspensionAdmin(
  targetUid: string,
  accountStatus: 'active' | 'suspended'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      accountStatus,
      lastActiveAt: new Date().toISOString(),
      lastActiveAtMs: Date.now(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}
