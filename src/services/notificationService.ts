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
import { NotificationItem } from '../types';

export type FirestoreNotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'chat_message'
  | 'chess_invite'
  | 'chess_result'
  | 'racing_invite'
  | 'racing_result'
  | 'carrom_invite'
  | 'carrom_result'
  | 'football_invite'
  | 'football_result';

export async function createUserNotification(params: {
  recipientUid: string;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  type: FirestoreNotificationType;
  title: string;
  message: string;
  actionView?: 'chatting' | 'chess';
  referenceId?: string;
  roomCode?: string;
}): Promise<void> {
  if (!params.recipientUid || !params.senderUid || params.recipientUid === params.senderUid) {
    return;
  }

  const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const payload: Record<string, any> = {
    id: notifId,
    recipientUid: params.recipientUid,
    senderUid: params.senderUid,
    senderName: (params.senderName || 'NEXORA Scholar').slice(0, 100),
    senderAvatar: (params.senderAvatar || '').slice(0, 500),
    type: params.type,
    title: params.title.slice(0, 150),
    message: params.message.slice(0, 500),
    read: false,
    createdAt: nowIso,
    createdAtMs: nowMs,
  };
  if (params.actionView) payload.actionView = params.actionView.slice(0, 40);
  if (params.referenceId) payload.referenceId = params.referenceId.slice(0, 260);
  if (params.roomCode) payload.roomCode = params.roomCode.slice(0, 24);

  try {
    await setDoc(doc(db, 'notifications', notifId), payload);
  } catch (err) {
    console.warn('Notification create warning:', err);
  }
}

export function subscribeUserNotifications(
  uid: string,
  onUpdate: (items: NotificationItem[]) => void
): () => void {
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: NotificationItem[] = snapshot.docs
        .map((d) => {
          const data = d.data() as any;
          const createdAtMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
          const timeStr = createdAtMs
            ? new Date(createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Just now';
          return {
            id: d.id,
            title: data.title || 'Update',
            message: data.message || '',
            timestamp: timeStr,
            type: data.type || 'chat_message',
            read: Boolean(data.read),
            actionUrl: data.actionView || undefined,
            referenceId: data.referenceId || undefined,
            roomCode: data.roomCode || undefined,
            senderUid: data.senderUid || undefined,
            senderName: data.senderName || undefined,
            senderAvatar: data.senderAvatar || undefined,
            _ms: createdAtMs,
          };
        })
        .sort((a: any, b: any) => b._ms - a._ms)
        .slice(0, 35)
        .map(({ _ms, ...rest }: any) => rest);
      onUpdate(items);
    },
    (error) => {
      console.warn('Notifications listener warning:', error);
    }
  );
}

export async function markFirestoreNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function dismissFirestoreNotification(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (err) {
    console.warn('Notification delete note:', err);
  }
}
