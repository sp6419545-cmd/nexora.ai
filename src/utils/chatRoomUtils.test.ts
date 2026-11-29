import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLIC_CHAT_WARNING_TEXT,
  PUBLIC_CHAT_SPAM_COOLDOWN_MS,
  canSendPublicMessage,
  sortAndDedupePublicMessages,
  buildDirectRoomId,
  isStrictDirectRoom,
  canUserAccessRoom,
  sortAndDedupeRoomMessages,
  sortChatRoomsByActivity,
  filterChatDirectoryUsers,
  resolveMessageStatus,
} from './chatRoomUtils';
import { ChatDirectoryUser, ChatRoom, ChatRoomMessage, PublicChatMessage } from '../types';

test('PUBLIC_CHAT_WARNING_TEXT matches exact required safety notice', () => {
  assert.equal(
    PUBLIC_CHAT_WARNING_TEXT,
    'Messages posted here are visible to all users. Do not share passwords, personal information, private documents, or sensitive details.'
  );
});

test('canSendPublicMessage enforces spam cooldown', () => {
  assert.deepEqual(canSendPublicMessage(0, 5000), { allowed: true, waitMs: 0 });
  const blocked = canSendPublicMessage(5000, 5500);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.waitMs, PUBLIC_CHAT_SPAM_COOLDOWN_MS - 500);
  assert.deepEqual(canSendPublicMessage(5000, 5000 + PUBLIC_CHAT_SPAM_COOLDOWN_MS), {
    allowed: true,
    waitMs: 0,
  });
});

test('sortAndDedupePublicMessages dedupes and orders ascending by timestamp', () => {
  const msgs: PublicChatMessage[] = [
    {
      id: 'p2',
      senderId: 'u2',
      senderName: 'Riya',
      senderAvatar: '',
      text: 'Announcement',
      isAnnouncement: true,
      timestamp: '',
      timestampMs: 2000,
    },
    {
      id: 'p1',
      senderId: 'u1',
      senderName: 'Aarav',
      senderAvatar: '',
      text: 'Hi everyone',
      isAnnouncement: false,
      timestamp: '',
      timestampMs: 1000,
    },
    {
      id: 'p1',
      senderId: 'u1',
      senderName: 'Aarav',
      senderAvatar: '',
      text: 'Hi everyone',
      isAnnouncement: false,
      timestamp: '',
      timestampMs: 1000,
    },
  ];

  const sorted = sortAndDedupePublicMessages(msgs);
  assert.equal(sorted.length, 2);
  assert.equal(sorted[0].id, 'p1');
  assert.equal(sorted[1].id, 'p2');
});

test('buildDirectRoomId produces symmetric deterministic 1-to-1 DM IDs', () => {
  assert.equal(buildDirectRoomId('userB', 'userA'), 'dm_userA_userB');
  assert.equal(buildDirectRoomId('userA', 'userB'), 'dm_userA_userB');
});

test('isStrictDirectRoom and canUserAccessRoom reject non-direct or multi-user group rooms', () => {
  const directRoom: ChatRoom = {
    id: 'dm_u1_u2',
    roomCode: 'DIRECT',
    roomType: 'direct',
    name: 'Riya',
    hostUid: 'u1',
    hostName: 'Aarav',
    participantUids: ['u1', 'u2'],
    participantInfo: {},
    isActive: true,
    lastMessage: 'Hello',
    lastMessageSenderId: 'u1',
    lastMessageAt: '',
    lastMessageAtMs: 1000,
    unreadCounts: {},
    createdAt: '',
    createdAtMs: 900,
    updatedAt: '',
  };

  assert.equal(isStrictDirectRoom(directRoom), true);
  assert.equal(canUserAccessRoom(directRoom, 'u1'), true);
  assert.equal(canUserAccessRoom(directRoom, 'u2'), true);
  assert.equal(canUserAccessRoom(directRoom, 'intruder'), false);

  const legacyGroupRoom: ChatRoom = {
    ...directRoom,
    id: 'room_1',
    roomCode: 'NAXORA-KL729',
    roomType: 'room',
    participantUids: ['u1', 'u2', 'u3'],
  };

  assert.equal(isStrictDirectRoom(legacyGroupRoom), false);
  assert.equal(canUserAccessRoom(legacyGroupRoom, 'u1'), false);
});

test('sortAndDedupeRoomMessages orders messages chronologically and resolves read/delivered status', () => {
  const msgs: ChatRoomMessage[] = [
    {
      id: 'm2',
      roomId: 'dm_u1_u2',
      senderId: 'u1',
      senderName: 'Aarav',
      senderAvatar: '',
      text: 'Second',
      status: 'sent',
      timestamp: '',
      timestampMs: 2000,
      deliveredTo: ['u2'],
      readBy: ['u1', 'u2'],
    },
    {
      id: 'm1',
      roomId: 'dm_u1_u2',
      senderId: 'u1',
      senderName: 'Aarav',
      senderAvatar: '',
      text: 'First',
      status: 'sent',
      timestamp: '',
      timestampMs: 1000,
      deliveredTo: ['u2'],
      readBy: ['u1'],
    },
  ];

  const sorted = sortAndDedupeRoomMessages(msgs);
  assert.equal(sorted.length, 2);
  assert.equal(sorted[0].id, 'm1');
  assert.equal(sorted[1].id, 'm2');
  assert.equal(resolveMessageStatus(sorted[0], ['u1', 'u2']), 'delivered');
  assert.equal(resolveMessageStatus(sorted[1], ['u1', 'u2']), 'read');
});

test('filterChatDirectoryUsers excludes self and sorts online users first', () => {
  const users: ChatDirectoryUser[] = [
    { uid: 'me', name: 'Me', username: 'me', inviteCode: '1', photoURL: '', grade: '10', online: true, lastSeen: '' },
    { uid: 'u2', name: 'Kabir', username: 'kabir', inviteCode: '2', photoURL: '', grade: '9', online: false, lastSeen: '' },
    { uid: 'u3', name: 'Ananya', username: 'ananya', inviteCode: '3', photoURL: '', grade: '10', online: true, lastSeen: '' },
  ];

  const allOthers = filterChatDirectoryUsers(users, 'me', '');
  assert.deepEqual(allOthers.map((u) => u.uid), ['u3', 'u2']);

  const searched = filterChatDirectoryUsers(users, 'me', 'kab');
  assert.deepEqual(searched.map((u) => u.uid), ['u2']);
});

test('sortChatRoomsByActivity orders newest message rooms on top', () => {
  const rOld = { id: 'dm_1', lastMessageAtMs: 100, createdAtMs: 100 } as ChatRoom;
  const rNew = { id: 'dm_2', lastMessageAtMs: 500, createdAtMs: 50 } as ChatRoom;
  assert.deepEqual(sortChatRoomsByActivity([rOld, rNew]).map((r) => r.id), ['dm_2', 'dm_1']);
});
