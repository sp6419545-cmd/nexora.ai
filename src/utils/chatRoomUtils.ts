import { ChatDirectoryUser, ChatRoom, ChatRoomMessage, PublicChatMessage } from '../types';

export const PUBLIC_CHAT_WARNING_TEXT =
  'Messages posted here are visible to all users. Do not share passwords, personal information, private documents, or sensitive details.';

export const PUBLIC_CHAT_SPAM_COOLDOWN_MS = 1500;

/**
 * Checks whether the public chat anti-spam cooldown has elapsed.
 */
export function canSendPublicMessage(
  lastSentMs: number,
  nowMs: number = Date.now()
): { allowed: boolean; waitMs: number } {
  if (!lastSentMs || lastSentMs <= 0) return { allowed: true, waitMs: 0 };
  const elapsed = nowMs - lastSentMs;
  if (elapsed >= PUBLIC_CHAT_SPAM_COOLDOWN_MS) {
    return { allowed: true, waitMs: 0 };
  }
  return { allowed: false, waitMs: PUBLIC_CHAT_SPAM_COOLDOWN_MS - elapsed };
}

/**
 * Deduplicates and chronologically orders public chat messages.
 */
export function sortAndDedupePublicMessages(
  messages: readonly PublicChatMessage[]
): PublicChatMessage[] {
  const map = new Map<string, PublicChatMessage>();
  for (const m of messages) {
    if (!m.id) continue;
    map.set(m.id, m);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Builds deterministic 1-to-1 direct room ID from two user UIDs.
 */
export function buildDirectRoomId(uidA: string, uidB: string): string {
  const sorted = [uidA.trim(), uidB.trim()].sort();
  return `dm_${sorted[0]}_${sorted[1]}`;
}

/**
 * Verifies strict 1-to-1 direct messaging room contract (`roomType === 'direct'` and 2 distinct participants).
 */
export function isStrictDirectRoom(room: ChatRoom | null | undefined): boolean {
  if (!room || room.roomType !== 'direct' || !Array.isArray(room.participantUids)) {
    return false;
  }
  const unique = new Set(room.participantUids.filter(Boolean));
  return room.participantUids.length === 2 && unique.size === 2;
}

/**
 * Checks whether a UID is permitted to view/participate in a strictly 1-to-1 room.
 */
export function canUserAccessRoom(room: ChatRoom | null | undefined, uid: string): boolean {
  if (!room || !uid || !isStrictDirectRoom(room)) return false;
  return room.participantUids.includes(uid);
}

/**
 * Resolves display title, avatar, and online status for a 1-to-1 conversation from `currentUid`.
 */
export function resolveRoomDisplayMeta(
  room: ChatRoom,
  currentUid: string,
  directoryUsers: readonly ChatDirectoryUser[]
): {
  title: string;
  subtitle: string;
  avatar: string;
  avatarKey?: string;
  username?: string;
  grade?: string;
  isDirect: boolean;
  peerUid: string;
  online: boolean;
  lastSeen?: string;
} {
  const peerUid = room.participantUids.find((id) => id !== currentUid) || '';
  const livePeer = directoryUsers.find((u) => u.uid === peerUid);
  const meta = peerUid ? room.participantInfo?.[peerUid] : undefined;
  const title = livePeer?.name || meta?.name || room.name || 'NEXORA Scholar';
  const avatar = livePeer?.photoURL || meta?.photoURL || '';
  const avatarKey = livePeer?.avatarKey || meta?.avatarKey || '';
  const username = livePeer?.username || meta?.username || '';
  const grade = livePeer?.grade || meta?.grade || '10';
  const online = Boolean(livePeer?.online);

  return {
    title,
    subtitle: online
      ? 'Online'
      : livePeer?.lastSeen
      ? formatLastSeenLabel(livePeer.lastSeen)
      : 'Offline',
    avatar,
    avatarKey,
    username,
    grade,
    isDirect: true,
    peerUid,
    online,
    lastSeen: livePeer?.lastSeen,
  };
}

/**
 * Sorts 1-to-1 direct rooms by most recent message activity, falling back to creation time.
 */
export function sortChatRoomsByActivity(rooms: readonly ChatRoom[]): ChatRoom[] {
  return [...rooms].sort((a, b) => {
    const aMs = a.lastMessageAtMs || a.createdAtMs || 0;
    const bMs = b.lastMessageAtMs || b.createdAtMs || 0;
    if (bMs !== aMs) return bMs - aMs;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Filters directory users by query text while excluding current user.
 */
export function filterChatDirectoryUsers(
  users: readonly ChatDirectoryUser[],
  currentUid: string,
  queryText: string
): ChatDirectoryUser[] {
  const q = (queryText || '').trim().toLowerCase();
  return users
    .filter((u) => u.uid && u.uid !== currentUid)
    .filter((u) => {
      if (!q) return true;
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.grade || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Number(b.online) - Number(a.online) || (a.name || '').localeCompare(b.name || ''));
}

/**
 * Computes chronological messages ensuring no duplicates and accurate ordering.
 */
export function sortAndDedupeRoomMessages(
  messages: readonly ChatRoomMessage[]
): ChatRoomMessage[] {
  const map = new Map<string, ChatRoomMessage>();
  for (const m of messages) {
    if (!m.id) continue;
    map.set(m.id, m);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Computes next message delivery/read status for UI display.
 */
export function resolveMessageStatus(
  msg: ChatRoomMessage,
  participantUids: readonly string[]
): ChatRoomMessage['status'] {
  if (msg.status === 'sending' || msg.status === 'failed') return msg.status;
  const others = participantUids.filter((id) => id !== msg.senderId);
  if (others.length > 0 && others.some((id) => msg.readBy?.includes(id))) {
    return 'read';
  }
  if (others.length > 0 && others.some((id) => msg.deliveredTo?.includes(id))) {
    return 'delivered';
  }
  return msg.status || 'sent';
}

export function formatMessageTime(msOrIso?: number | string): string {
  if (!msOrIso) return '';
  const date = typeof msOrIso === 'number' ? new Date(msOrIso) : new Date(msOrIso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatLastSeenLabel(isoOrMs?: string | number): string {
  if (!isoOrMs) return 'Offline';
  const date = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return 'Offline';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}
