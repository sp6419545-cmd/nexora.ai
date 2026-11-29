/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { RunnerMode } from '../utils/runnerEngine';

export interface RunnerScoreEntry {
  uid: string;
  name: string;
  avatarKey?: string;
  score: number;
  distanceMeters: number;
  coins: number;
  mode: RunnerMode;
  updatedAtMs: number;
}

const RUNNER_SCORES_COLLECTION = 'runner_scores';

export async function saveRunnerHighScore(entry: Omit<RunnerScoreEntry, 'updatedAtMs'>): Promise<boolean> {
  if (!entry.uid || entry.uid.startsWith('guest')) return false;
  try {
    const ref = doc(db, RUNNER_SCORES_COLLECTION, entry.uid);
    const snap = await getDoc(ref);
    const existingScore = snap.exists() ? Number(snap.data()?.score || 0) : 0;
    if (snap.exists() && entry.score <= existingScore) {
      return false;
    }

    const payload: RunnerScoreEntry = {
      uid: entry.uid,
      name: (entry.name || 'Scholar').slice(0, 100),
      ...(entry.avatarKey ? { avatarKey: entry.avatarKey } : {}),
      score: Math.max(0, Math.min(1000000, Math.round(entry.score))),
      distanceMeters: Math.max(0, Math.min(500000, Math.round(entry.distanceMeters))),
      coins: Math.max(0, Math.min(50000, Math.round(entry.coins))),
      mode: entry.mode,
      updatedAtMs: Date.now(),
    };
    await setDoc(ref, payload);
    return true;
  } catch (err) {
    console.warn('Unable to save runner high score:', err);
    return false;
  }
}

export function subscribeRunnerLeaderboard(
  callback: (entries: RunnerScoreEntry[]) => void
): () => void {
  const q = query(
    collection(db, RUNNER_SCORES_COLLECTION),
    orderBy('score', 'desc'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => d.data() as RunnerScoreEntry));
    },
    () => callback([])
  );
}
