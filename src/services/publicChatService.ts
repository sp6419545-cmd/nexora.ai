import {
  collection,
  db,
  deleteDoc,
  doc,
  handleFirestoreError,
  limit,
  onSnapshot,
  OperationType,
  orderBy,
  query,
  setDoc,
} from '../firebase';
import { PublicChatMessage } from '../types';
import { sortAndDedupePublicMessages } from '../utils/chatRoomUtils';

function mapPublicChatDoc(id: string, data: any): PublicChatMessage {
  return {
    id,
    senderId: String(data.senderId || ''),
    senderName: String(data.senderName || 'NEXORA Scholar'),
    senderAvatar: String(data.senderAvatar || ''),
    senderAvatarKey: typeof data.senderAvatarKey === 'string' ? data.senderAvatarKey : undefined,
    senderGrade: typeof data.senderGrade === 'string' ? data.senderGrade : undefined,
    senderRole:
      data.senderRole === 'admin' || data.senderRole === 'teacher' ? data.senderRole : 'student',
    text: String(data.text || ''),
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl ? data.imageUrl : undefined,
    storagePath:
      typeof data.storagePath === 'string' && data.storagePath ? data.storagePath : undefined,
    isAnnouncement: Boolean(data.isAnnouncement),
    deleted: Boolean(data.deleted),
    timestamp: String(data.timestamp || ''),
    timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0,
  };
}

/**
 * Subscribe to the global NEXORA Public Chat stream (`/publicChat/{messageId}`).
 * Fetches the newest `messageLimit` messages and orders them chronologically for reading.
 */
export function subscribePublicChatMessages(
  messageLimit: number,
  onUpdate: (messages: PublicChatMessage[], rawCount: number) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeLimit = Math.max(20, Math.min(250, messageLimit || 50));
  const q = query(
    collection(db, 'publicChat'),
    orderBy('timestampMs', 'desc'),
    limit(safeLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      const mapped = snap.docs
        .map((d) => mapPublicChatDoc(d.id, d.data()))
        .filter((m) => !m.deleted);
      onUpdate(sortAndDedupePublicMessages(mapped), snap.docs.length);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Public chat listener warning:', err);
    }
  );
}

/**
 * Post a message (or admin announcement) into `/publicChat/{messageId}`.
 */
export async function sendPublicChatMessage(params: {
  sender: {
    uid: string;
    name: string;
    avatar: string;
    avatarKey?: string;
    grade?: string;
    role?: 'student' | 'teacher' | 'admin';
    isAdmin?: boolean;
  };
  text: string;
  imageUrl?: string;
  storagePath?: string;
  isAnnouncement?: boolean;
}): Promise<PublicChatMessage> {
  const { sender } = params;
  if (!sender.uid) {
    throw new Error('Authentication required to post in Public Chat.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const messageId = `pub_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanText = (params.text || '').trim().slice(0, 2000);
  const canAnnounce = Boolean(sender.isAdmin && params.isAnnouncement);

  if (!cleanText && !params.imageUrl) {
    throw new Error('Enter a message or attach an image.');
  }

  const payload: PublicChatMessage = {
    id: messageId,
    senderId: sender.uid,
    senderName: (sender.name || 'NEXORA Scholar').slice(0, 100),
    senderAvatar: (sender.avatar || '').slice(0, 500),
    ...(sender.avatarKey ? { senderAvatarKey: sender.avatarKey.slice(0, 64) } : {}),
    ...(sender.grade ? { senderGrade: sender.grade.slice(0, 24) } : {}),
    senderRole: sender.isAdmin ? 'admin' : sender.role === 'teacher' ? 'teacher' : 'student',
    text: cleanText,
    ...(params.imageUrl ? { imageUrl: params.imageUrl.slice(0, 250000) } : {}),
    ...(params.storagePath ? { storagePath: params.storagePath.slice(0, 500) } : {}),
    isAnnouncement: canAnnounce,
    timestamp: nowIso,
    timestampMs: nowMs,
  };

  try {
    await setDoc(doc(db, 'publicChat', messageId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `publicChat/${messageId}`);
  }

  return payload;
}

/**
 * Delete a public chat message (permitted for message author or Admin moderation).
 */
export async function deletePublicChatMessage(messageId: string): Promise<void> {
  if (!messageId) return;
  try {
    await deleteDoc(doc(db, 'publicChat', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `publicChat/${messageId}`);
  }
}

/**
 * Report an inappropriate public chat message or user to NAXORA moderators.
 */
export async function submitPublicChatReport(params: {
  reporterUid: string;
  reportedUid: string;
  messageId?: string;
  reason: string;
}): Promise<void> {
  if (!params.reporterUid || !params.reportedUid || params.reporterUid === params.reportedUid) {
    return;
  }
  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  try {
    await setDoc(doc(db, 'chatReports', reportId), {
      id: reportId,
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      chatId: 'public_chat',
      ...(params.messageId ? { messageId: params.messageId.slice(0, 260) } : {}),
      reason: params.reason.trim().slice(0, 500),
      status: 'open',
      createdAt: nowIso,
      createdAtMs: nowMs,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chatReports/${reportId}`);
  }
}
