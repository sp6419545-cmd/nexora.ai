import {
  db,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { AiStudioVideoRecord } from '../types';
import { sanitizeStudioVideoForFirestore } from '../utils/studioUtils';

export function subscribeStudioVideos(
  uid: string,
  onUpdate: (videos: AiStudioVideoRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'studioVideos'),
    orderBy('createdAtMs', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: AiStudioVideoRecord[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as AiStudioVideoRecord;
        items.push({ ...data, id: docSnap.id });
      });
      onUpdate(items);
    },
    (err) => {
      console.warn('Studio videos listener error:', err);
      onError?.(err);
    }
  );
}

export async function saveStudioVideoRecord(
  uid: string,
  record: AiStudioVideoRecord
): Promise<void> {
  const payload = sanitizeStudioVideoForFirestore(uid, record);
  const path = `users/${uid}/studioVideos/${payload.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studioVideos', payload.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStudioVideoRecord(uid: string, videoId: string): Promise<void> {
  const path = `users/${uid}/studioVideos/${videoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studioVideos', videoId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
