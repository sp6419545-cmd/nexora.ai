import {
  arrayUnion,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  handleFirestoreError,
  increment,
  limit,
  onSnapshot,
  OperationType,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '../firebase';
import {
  BlockedUserRecord,
  ChatDirectoryUser,
  ChatReportRecord,
  ChatRoom,
  ChatRoomMessage,
  DirectChatReplyPreview,
} from '../types';
import {
  buildDirectRoomId,
  isStrictDirectRoom,
  sortAndDedupeRoomMessages,
  sortChatRoomsByActivity,
} from '../utils/chatRoomUtils';
import { createUserNotification } from './notificationService';

function mapChatRoomDoc(id: string, data: any): ChatRoom {
  return {
    id,
    roomCode: String(data.roomCode || ''),
    roomType: data.roomType === 'direct' ? 'direct' : 'room',
    name: String(data.name || 'Study Room'),
    hostUid: String(data.hostUid || ''),
    hostName: String(data.hostName || 'NEXORA Scholar'),
    participantUids: Array.isArray(data.participantUids) ? data.participantUids.map(String) : [],
    participantInfo: data.participantInfo && typeof data.participantInfo === 'object' ? data.participantInfo : {},
    isActive: data.isActive !== false,
    lastMessage: String(data.lastMessage || ''),
    lastMessageSenderId: String(data.lastMessageSenderId || ''),
    lastMessageSenderName: data.lastMessageSenderName ? String(data.lastMessageSenderName) : undefined,
    lastMessageAt: String(data.lastMessageAt || ''),
    lastMessageAtMs: typeof data.lastMessageAtMs === 'number' ? data.lastMessageAtMs : 0,
    unreadCounts: data.unreadCounts && typeof data.unreadCounts === 'object' ? data.unreadCounts : {},
    typing: data.typing && typeof data.typing === 'object' ? data.typing : {},
    createdAt: String(data.createdAt || ''),
    createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
    updatedAt: String(data.updatedAt || ''),
  };
}

function mapChatMessageDoc(id: string, roomId: string, data: any): ChatRoomMessage {
  return {
    id,
    roomId: String(data.roomId || roomId),
    senderId: String(data.senderId || ''),
    senderName: String(data.senderName || 'NEXORA Scholar'),
    senderAvatar: String(data.senderAvatar || ''),
    text: String(data.text || ''),
    messageType: data.messageType || 'text',
    imageUrl: data.imageUrl || undefined,
    fileUrl: data.fileUrl || undefined,
    fileName: data.fileName || undefined,
    fileType: data.fileType || undefined,
    fileSize: typeof data.fileSize === 'number' ? data.fileSize : undefined,
    replyTo: data.replyTo || undefined,
    chessRoomId: data.chessRoomId || undefined,
    chessRoomCode: data.chessRoomCode || undefined,
    status: data.status || 'sent',
    deleted: Boolean(data.deleted),
    timestamp: String(data.timestamp || ''),
    timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0,
    deliveredTo: Array.isArray(data.deliveredTo) ? data.deliveredTo.map(String) : [],
    readBy: Array.isArray(data.readBy) ? data.readBy.map(String) : [],
  };
}

export async function syncUserDirectoryPresence(
  profile: {
    uid: string;
    name: string;
    username?: string;
    inviteCode?: string;
    photoURL?: string;
    avatarKey?: string;
    grade?: string;
  },
  online: boolean
): Promise<void> {
  if (!profile.uid) return;
  const path = `userDirectory/${profile.uid}`;
  try {
    await setDoc(
      doc(db, 'userDirectory', profile.uid),
      {
        uid: profile.uid,
        name: (profile.name || 'NEXORA Scholar').slice(0, 100),
        username: (profile.username || '').slice(0, 40),
        inviteCode: (profile.inviteCode || '').slice(0, 24),
        photoURL: (profile.photoURL || '').slice(0, 500),
        ...(typeof profile.avatarKey === 'string'
          ? { avatarKey: profile.avatarKey.slice(0, 64) }
          : {}),
        grade: (profile.grade || '10').slice(0, 24),
        online,
        lastSeen: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Directory presence sync warning:', path, error);
  }
}

export function subscribeUserDirectory(
  currentUid: string,
  onUpdate: (users: ChatDirectoryUser[]) => void
): () => void {
  const q = query(collection(db, 'userDirectory'), where('uid', '>', ''), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const users: ChatDirectoryUser[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            name: String(data.name || 'NEXORA Scholar'),
            username: String(data.username || ''),
            inviteCode: String(data.inviteCode || ''),
            photoURL: String(data.photoURL || ''),
            avatarKey: typeof data.avatarKey === 'string' ? data.avatarKey : '',
            grade: String(data.grade || '10'),
            online: Boolean(data.online),
            lastSeen: String(data.lastSeen || ''),
          };
        })
        .filter((u) => u.uid !== currentUid);
      onUpdate(users);
    },
    (error) => {
      console.warn('User directory subscription warning:', error);
    }
  );
}

/**
 * Subscribe strictly to 1-to-1 direct conversations (`dm_<uidA>_<uidB>`) where current user is a participant.
 */
export function subscribeMyChatRooms(
  uid: string,
  onUpdate: (rooms: ChatRoom[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'chatRooms'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs
        .map((d) => mapChatRoomDoc(d.id, d.data()))
        .filter((room) => isStrictDirectRoom(room));
      onUpdate(sortChatRoomsByActivity(rooms));
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Chat rooms listener warning:', err);
    }
  );
}

export function subscribeBlockedUsers(
  myUid: string,
  onUpdate: (blocked: BlockedUserRecord[]) => void
): () => void {
  if (!myUid) return () => {};
  const q = query(collection(db, 'users', myUid, 'blockedUsers'));
  return onSnapshot(
    q,
    (snap) => {
      const list: BlockedUserRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          name: String(data.name || 'User'),
          photoURL: data.photoURL ? String(data.photoURL) : undefined,
          blockedAt: String(data.blockedAt || ''),
          blockedAtMs: typeof data.blockedAtMs === 'number' ? data.blockedAtMs : 0,
        };
      });
      onUpdate(list);
    },
    (err) => {
      console.warn('Blocked users subscription warning:', err);
    }
  );
}

export async function blockChatUser(
  myUid: string,
  peer: { uid: string; name: string; photoURL?: string }
): Promise<void> {
  if (!myUid || !peer.uid || myUid === peer.uid) return;
  const nowMs = Date.now();
  const payload: BlockedUserRecord = {
    uid: peer.uid,
    name: (peer.name || 'NEXORA Scholar').slice(0, 100),
    ...(peer.photoURL ? { photoURL: peer.photoURL.slice(0, 500) } : {}),
    blockedAt: new Date(nowMs).toISOString(),
    blockedAtMs: nowMs,
  };
  try {
    await setDoc(doc(db, 'users', myUid, 'blockedUsers', peer.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${myUid}/blockedUsers/${peer.uid}`);
  }
}

export async function unblockChatUser(myUid: string, peerUid: string): Promise<void> {
  if (!myUid || !peerUid) return;
  try {
    await deleteDoc(doc(db, 'users', myUid, 'blockedUsers', peerUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${myUid}/blockedUsers/${peerUid}`);
  }
}

/**
 * Ensures or creates a private 1-to-1 room between two registered users (`dm_<uidA>_<uidB>`).
 */
export async function ensureDirectChatRoom(
  me: { uid: string; name: string; username?: string; photoURL?: string; grade?: string },
  peer: { uid: string; name: string; username?: string; photoURL?: string; grade?: string }
): Promise<ChatRoom> {
  if (!me.uid || !peer.uid || me.uid === peer.uid) {
    throw new Error('Two distinct registered users are required for direct messaging.');
  }

  const roomId = buildDirectRoomId(me.uid, peer.uid);
  const roomRef = doc(db, 'chatRooms', roomId);

  try {
    const existing = await getDoc(roomRef);
    if (existing.exists()) {
      return mapChatRoomDoc(existing.id, existing.data());
    }
  } catch (err) {
    console.warn('Direct room lookup warning:', err);
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const participants = [me.uid, peer.uid].sort();

  const newRoom: ChatRoom = {
    id: roomId,
    roomCode: 'DIRECT',
    roomType: 'direct',
    name: (peer.name || 'Direct Chat').slice(0, 120),
    hostUid: me.uid,
    hostName: (me.name || 'Scholar').slice(0, 100),
    participantUids: participants,
    participantInfo: {
      [me.uid]: {
        name: (me.name || 'Scholar').slice(0, 100),
        ...(me.username ? { username: me.username.slice(0, 40) } : {}),
        photoURL: (me.photoURL || '').slice(0, 500),
        ...(me.grade ? { grade: me.grade.slice(0, 24) } : {}),
        joinedAtMs: nowMs,
      },
      [peer.uid]: {
        name: (peer.name || 'Scholar').slice(0, 100),
        ...(peer.username ? { username: peer.username.slice(0, 40) } : {}),
        photoURL: (peer.photoURL || '').slice(0, 500),
        ...(peer.grade ? { grade: peer.grade.slice(0, 24) } : {}),
        joinedAtMs: nowMs,
      },
    },
    isActive: true,
    lastMessage: '',
    lastMessageSenderId: '',
    lastMessageAt: nowIso,
    lastMessageAtMs: nowMs,
    unreadCounts: { [me.uid]: 0, [peer.uid]: 0 },
    typing: {},
    createdAt: nowIso,
    createdAtMs: nowMs,
    updatedAt: nowIso,
  };

  try {
    await setDoc(roomRef, newRoom);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chatRooms/${roomId}`);
  }

  return newRoom;
}

export function subscribeChatRoomMessages(
  roomId: string,
  onUpdate: (messages: ChatRoomMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'chatRooms', roomId, 'messages'),
    orderBy('timestampMs', 'asc'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapChatMessageDoc(d.id, roomId, d.data()));
      onUpdate(sortAndDedupeRoomMessages(items));
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Room messages listener warning:', err);
    }
  );
}

/**
 * Send a persisted real-time message into a ChatRoom (`text`, `image`, `file`, or chess event).
 */
export async function sendChatRoomMessage(params: {
  room: ChatRoom;
  sender: { uid: string; name: string; avatar: string };
  text: string;
  messageId?: string;
  options?: {
    messageType?: ChatRoomMessage['messageType'];
    imageUrl?: string;
    fileUrl?: string;
    fileName?: string;
    fileType?: string;
    fileSize?: number;
    replyTo?: DirectChatReplyPreview;
    chessRoomId?: string;
    chessRoomCode?: string;
    skipNotification?: boolean;
  };
}): Promise<ChatRoomMessage> {
  const { room, sender, text, options } = params;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const messageId =
    params.messageId || `msg_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

  const cleanText = (text || '').trim().slice(0, 4000);
  const messageDoc: ChatRoomMessage = {
    id: messageId,
    roomId: room.id,
    senderId: sender.uid,
    senderName: (sender.name || 'Scholar').slice(0, 100),
    senderAvatar: (sender.avatar || '').slice(0, 500),
    text: cleanText,
    messageType: options?.messageType || 'text',
    ...(options?.imageUrl ? { imageUrl: options.imageUrl.slice(0, 250000) } : {}),
    ...(options?.fileUrl ? { fileUrl: options.fileUrl.slice(0, 250000) } : {}),
    ...(options?.fileName ? { fileName: options.fileName.slice(0, 200) } : {}),
    ...(options?.fileType ? { fileType: options.fileType.slice(0, 120) } : {}),
    ...(typeof options?.fileSize === 'number' ? { fileSize: options.fileSize } : {}),
    ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
    ...(options?.chessRoomId ? { chessRoomId: options.chessRoomId } : {}),
    ...(options?.chessRoomCode ? { chessRoomCode: options.chessRoomCode } : {}),
    status: 'sent',
    timestamp: nowIso,
    timestampMs: nowMs,
    deliveredTo: [sender.uid],
    readBy: [sender.uid],
  };

  const previewText =
    cleanText ||
    (options?.messageType === 'image'
      ? '📷 Image'
      : options?.messageType === 'file'
      ? `📎 ${options.fileName || 'File attachment'}`
      : 'New message');

  const unreadUpdates: Record<string, any> = {};
  for (const pid of room.participantUids) {
    if (pid === sender.uid) {
      unreadUpdates[`unreadCounts.${pid}`] = 0;
    } else {
      unreadUpdates[`unreadCounts.${pid}`] = increment(1);
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'chatRooms', room.id, 'messages', messageId), messageDoc);
  batch.update(doc(db, 'chatRooms', room.id), {
    lastMessage: previewText.slice(0, 500),
    lastMessageSenderId: sender.uid,
    lastMessageSenderName: (sender.name || 'Scholar').slice(0, 100),
    lastMessageAt: nowIso,
    lastMessageAtMs: nowMs,
    updatedAt: nowIso,
    [`typing.${sender.uid}`]: 0,
    ...unreadUpdates,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chatRooms/${room.id}/messages/${messageId}`);
  }

  // Send notification to peers in 1-to-1 chats or small rooms (best-effort)
  if (!options?.skipNotification && room.roomType === 'direct') {
    const peerUid = room.participantUids.find((id) => id !== sender.uid);
    if (peerUid) {
      createUserNotification({
        recipientUid: peerUid,
        senderUid: sender.uid,
        senderName: sender.name,
        senderAvatar: sender.avatar,
        type: options?.messageType === 'chess_invite' ? 'chess_invite' : 'chat_message',
        title: `${sender.name} sent a message`,
        message: previewText.slice(0, 160),
        actionView: options?.messageType === 'chess_invite' ? 'chess' : 'chatting',
        referenceId: room.id,
      }).catch(() => {});
    }
  }

  return messageDoc;
}

export async function markChatRoomMessagesRead(
  roomId: string,
  myUid: string,
  unreadMessages: readonly ChatRoomMessage[]
): Promise<void> {
  if (!roomId || !myUid) return;
  try {
    const batch = writeBatch(db);
    let hasUpdates = false;

    for (const msg of unreadMessages) {
      if (msg.senderId === myUid) continue;
      if (!msg.readBy.includes(myUid) || !msg.deliveredTo.includes(myUid)) {
        hasUpdates = true;
        batch.update(doc(db, 'chatRooms', roomId, 'messages', msg.id), {
          deliveredTo: arrayUnion(myUid),
          readBy: arrayUnion(myUid),
          status: 'read',
        });
      }
    }

    batch.update(doc(db, 'chatRooms', roomId), {
      [`unreadCounts.${myUid}`]: 0,
    });
    hasUpdates = true;

    if (hasUpdates) {
      await batch.commit();
    }
  } catch {
    // Best-effort read receipt update
  }
}

export async function updateChatRoomTyping(
  roomId: string,
  myUid: string,
  isTyping: boolean
): Promise<void> {
  if (!roomId || !myUid) return;
  try {
    await updateDoc(doc(db, 'chatRooms', roomId), {
      [`typing.${myUid}`]: isTyping ? Date.now() : 0,
    });
  } catch {
    // Non-critical
  }
}

export async function softDeleteChatRoomMessage(
  roomId: string,
  messageId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'chatRooms', roomId, 'messages', messageId), {
      deleted: true,
      text: 'This message was deleted',
      messageType: 'text',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${roomId}/messages/${messageId}`);
  }
}

export async function submitRoomReport(params: {
  reporterUid: string;
  reportedUid: string;
  roomId: string;
  messageId?: string;
  roomCode?: string;
  reason: string;
}): Promise<void> {
  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  try {
    await setDoc(doc(db, 'chatReports', reportId), {
      id: reportId,
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      chatId: params.roomId,
      ...(params.messageId ? { messageId: params.messageId.slice(0, 260) } : {}),
      ...(params.roomCode ? { roomCode: params.roomCode } : {}),
      reason: params.reason.trim().slice(0, 500),
      status: 'open',
      createdAt: nowIso,
      createdAtMs: nowMs,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chatReports/${reportId}`);
  }
}

// ==========================================
// ADMIN CHAT MODERATION & ROOM CONTROLS
// ==========================================

export function subscribeAllChatRoomsForAdmin(
  onUpdate: (rooms: ChatRoom[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'chatRooms'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs.map((d) => mapChatRoomDoc(d.id, d.data()));
      onUpdate(sortChatRoomsByActivity(rooms));
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Admin chat rooms listener warning:', err);
    }
  );
}

export async function toggleChatRoomActiveAdmin(
  room: ChatRoom,
  nextIsActive: boolean
): Promise<void> {
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(doc(db, 'chatRooms', room.id), {
    isActive: nextIsActive,
    updatedAt: nowIso,
  });
  if (room.roomType === 'room' && room.roomCode && room.roomCode !== 'DIRECT') {
    batch.update(doc(db, 'chatRoomCodes', room.roomCode), {
      isActive: nextIsActive,
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chatRooms/${room.id}`);
  }
}

export async function deleteChatRoomAdmin(room: ChatRoom): Promise<void> {
  try {
    // Delete lookup code first if it exists
    if (room.roomType === 'room' && room.roomCode && room.roomCode !== 'DIRECT') {
      await deleteDoc(doc(db, 'chatRoomCodes', room.roomCode)).catch(() => {});
    }
    await deleteDoc(doc(db, 'chatRooms', room.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chatRooms/${room.id}`);
  }
}

export function subscribeChatReportsForAdmin(
  onUpdate: (reports: ChatReportRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'chatReports'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatReportRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const status: 'open' | 'resolved' = data.status === 'resolved' ? 'resolved' : 'open';
          return {
            id: d.id,
            reporterUid: String(data.reporterUid || ''),
            reportedUid: String(data.reportedUid || ''),
            chatId: String(data.chatId || ''),
            messageId: data.messageId ? String(data.messageId) : undefined,
            roomCode: data.roomCode ? String(data.roomCode) : undefined,
            reason: String(data.reason || ''),
            status,
            createdAt: String(data.createdAt || ''),
            createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Admin chat reports listener warning:', err);
    }
  );
}

export async function resolveChatReportAdmin(reportId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chatReports', reportId), { status: 'resolved' });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chatReports/${reportId}`);
  }
}

export async function deleteChatReportAdmin(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chatReports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chatReports/${reportId}`);
  }
}
