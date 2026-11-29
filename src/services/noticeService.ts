import {
  db,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import { Notice } from '../types';
import { sortNoticesForFeed } from '../utils/analyticsUtils';

const NOTICES_COLLECTION = 'notices';

export function subscribePublishedNotices(
  onUpdate: (notices: Notice[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, NOTICES_COLLECTION), where('isPublished', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Notice[] = snapshot.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: d.id,
          title: data.title || '',
          content: data.content || '',
          category: data.category || 'Academic',
          priority: data.priority || 'normal',
          publishedAt: data.publishedAt || new Date().toISOString().slice(0, 10),
          imageUrl: data.imageUrl || undefined,
          isPinned: Boolean(data.isPinned),
          isPublished: data.isPublished !== false,
          createdBy: data.createdBy,
          updatedAt: data.updatedAt,
        };
      });
      onUpdate(sortNoticesForFeed(list, false));
    },
    (error) => {
      console.warn('Published notices listener warning:', error);
      onError?.(error);
    }
  );
}

export function subscribeAllNoticesForAdmin(
  onUpdate: (notices: Notice[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const colRef = collection(db, NOTICES_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: Notice[] = snapshot.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: d.id,
          title: data.title || '',
          content: data.content || '',
          category: data.category || 'Academic',
          priority: data.priority || 'normal',
          publishedAt: data.publishedAt || new Date().toISOString().slice(0, 10),
          imageUrl: data.imageUrl || undefined,
          isPinned: Boolean(data.isPinned),
          isPublished: data.isPublished !== false,
          createdBy: data.createdBy,
          updatedAt: data.updatedAt,
        };
      });
      onUpdate(sortNoticesForFeed(list, true));
    },
    (error) => {
      console.warn('Admin notices listener warning:', error);
      onError?.(error);
    }
  );
}

export async function createNoticeInFirestore(notice: Notice): Promise<void> {
  const path = `${NOTICES_COLLECTION}/${notice.id}`;
  const payload: Record<string, any> = {
    id: notice.id,
    title: notice.title.slice(0, 200),
    content: notice.content.slice(0, 5000),
    category: notice.category,
    priority: notice.priority,
    publishedAt: notice.publishedAt,
    isPinned: Boolean(notice.isPinned),
    isPublished: Boolean(notice.isPublished),
    updatedAt: new Date().toISOString(),
  };
  if (notice.imageUrl) {
    payload.imageUrl = notice.imageUrl;
  }
  if (notice.createdBy) {
    payload.createdBy = notice.createdBy;
  }

  try {
    await setDoc(doc(db, NOTICES_COLLECTION, notice.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNoticeInFirestore(
  id: string,
  updates: Partial<Notice>,
  fallbackFullNotice?: Notice
): Promise<void> {
  const path = `${NOTICES_COLLECTION}/${id}`;
  const payload: Record<string, any> = {
    updatedAt: new Date().toISOString(),
  };
  if (updates.title !== undefined) payload.title = updates.title.slice(0, 200);
  if (updates.content !== undefined) payload.content = updates.content.slice(0, 5000);
  if (updates.category !== undefined) payload.category = updates.category;
  if (updates.priority !== undefined) payload.priority = updates.priority;
  if (updates.publishedAt !== undefined) payload.publishedAt = updates.publishedAt;
  if (updates.isPinned !== undefined) payload.isPinned = Boolean(updates.isPinned);
  if (updates.isPublished !== undefined) payload.isPublished = Boolean(updates.isPublished);
  if (updates.imageUrl !== undefined) payload.imageUrl = updates.imageUrl;

  try {
    await updateDoc(doc(db, NOTICES_COLLECTION, id), payload);
  } catch (error: any) {
    if (
      fallbackFullNotice &&
      (error?.code === 'not-found' ||
        (error instanceof Error && error.message.toLowerCase().includes('no document to update')))
    ) {
      await createNoticeInFirestore({ ...fallbackFullNotice, ...updates, id });
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNoticeInFirestore(id: string): Promise<void> {
  const path = `${NOTICES_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, NOTICES_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
