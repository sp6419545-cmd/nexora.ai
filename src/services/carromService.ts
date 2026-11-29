/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CarromGameState,
  CarromPlayer,
  CarromSide,
  CarromTeam,
  createInitialCarromCoins,
  getSideSequenceStartingAt,
} from '../utils/carromEngine';
import { createUserNotification } from './notificationService';

export interface CarromRoom {
  id: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostAvatar: string;
  hostAvatarKey?: string;
  invitedUid?: string;
  invitedName?: string;
  invitedUids?: string[];
  participantUids: string[];
  mode: '2p' | '3p';
  maxPlayers: 2 | 3;
  isPublic?: boolean;
  players: CarromPlayer[];
  gameState: CarromGameState;
  rematchRoomId?: string;
  status: 'waiting' | 'active' | 'completed';
  createdAt: string;
  createdAtMs: number;
  updatedAt?: string;
}

export interface CarromMatchRecord {
  id: string;
  mode: 'computer' | 'multiplayer';
  boardMode: '2p' | '3p';
  players: string[];
  playerNames: string[];
  winnerTeam: CarromTeam;
  scoreW: number;
  scoreB: number;
  reason: string;
  playedAtMs: number;
}

const ROOMS_COLLECTION = 'carrom_rooms';
const HISTORY_COLLECTION = 'carrom_history';

export function generateCarromRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function createCarromRoom(params: {
  host: { uid: string; name: string; avatar: string; avatarKey?: string };
  invitedPeer?: { uid: string; name: string; avatar: string; avatarKey?: string };
  mode?: '2p' | '3p';
  isPublic?: boolean;
  preferredSide?: CarromSide;
}): Promise<CarromRoom> {
  const roomId = `carrom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const roomCode = generateCarromRoomCode();
  const mode: '2p' | '3p' = params.mode === '3p' ? '3p' : '2p';
  const maxPlayers: 2 | 3 = mode === '3p' ? 3 : 2;
  const startSide: CarromSide = params.preferredSide || 'south';
  const nowIso = new Date().toISOString();

  const hostPlayer: CarromPlayer = {
    uid: params.host.uid,
    name: (params.host.name || 'Host').slice(0, 100),
    avatar: (params.host.avatar || '').slice(0, 500),
    ...(params.host.avatarKey ? { avatarKey: params.host.avatarKey } : {}),
    team: 'w',
    seat: 0,
    side: startSide,
    isComputer: false,
  };

  const gameState: CarromGameState = {
    mode,
    players: [hostPlayer],
    activePlayerIndex: 0,
    turnTeam: 'w',
    coins: createInitialCarromCoins(),
    queenState: 'on_board',
    queenPendingTeam: null,
    queenPendingUid: null,
    queenCoveredByUid: null,
    scoreW: 0,
    scoreB: 0,
    playerScores: { [params.host.uid]: 0 },
    status: 'waiting',
    lastAction: params.invitedPeer
      ? `${params.host.name} invited ${params.invitedPeer.name} to Carrom Room ${roomCode} (${mode.toUpperCase()}).`
      : params.isPublic
      ? `${params.host.name} opened a Public ${mode.toUpperCase()} Carrom table (${roomCode}). Waiting for challengers...`
      : `${params.host.name} opened Private Carrom Room ${roomCode} (${mode.toUpperCase()}).`,
    shotCount: 0,
  };

  const room: CarromRoom = {
    id: roomId,
    roomCode,
    hostUid: params.host.uid,
    hostName: (params.host.name || 'Host').slice(0, 100),
    hostAvatar: (params.host.avatar || '').slice(0, 500),
    ...(params.host.avatarKey ? { hostAvatarKey: params.host.avatarKey } : {}),
    invitedUid: params.invitedPeer?.uid || '',
    invitedName: params.invitedPeer?.name || '',
    invitedUids: params.invitedPeer?.uid ? [params.invitedPeer.uid] : [],
    participantUids: [params.host.uid],
    mode,
    maxPlayers,
    isPublic: Boolean(params.isPublic),
    players: [hostPlayer],
    gameState,
    rematchRoomId: '',
    status: 'waiting',
    createdAt: nowIso,
    createdAtMs: Date.now(),
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, ROOMS_COLLECTION, roomId), room);

    if (params.invitedPeer?.uid && params.invitedPeer.uid !== params.host.uid) {
      await createUserNotification({
        recipientUid: params.invitedPeer.uid,
        senderUid: params.host.uid,
        senderName: params.host.name,
        senderAvatar: params.host.avatar,
        type: 'carrom_invite',
        title: `Carrom Challenge from ${params.host.name}`,
        message: `${params.host.name} invited you to play ${mode.toUpperCase()} Carrom Striker (Room ${roomCode}).`,
        actionView: 'chess',
        referenceId: roomId,
        roomCode,
      });
    }

    return room;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${ROOMS_COLLECTION}/${roomId}`);
  }
}

export async function findOrCreatePublicCarromRoom(params: {
  user: { uid: string; name: string; avatar: string; avatarKey?: string };
  mode: '2p' | '3p';
  preferredSide?: CarromSide;
}): Promise<CarromRoom> {
  const cleanMode: '2p' | '3p' = params.mode === '3p' ? '3p' : '2p';
  try {
    const q = query(
      collection(db, ROOMS_COLLECTION),
      where('status', '==', 'waiting'),
      where('isPublic', '==', true),
      limit(15)
    );
    const snap = await getDocs(q);
    const candidates = snap.docs
      .map((d) => ({ ...(d.data() as CarromRoom), id: d.id }))
      .filter(
        (r) =>
          r.mode === cleanMode &&
          r.players.length < r.maxPlayers &&
          !r.players.some((p) => p.uid === params.user.uid)
      )
      .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));

    if (candidates.length > 0) {
      return await joinCarromRoom(candidates[0], params.user);
    }
  } catch (err) {
    console.warn('Public carrom matchmaking lookup fallback to new room:', err);
  }

  return await createCarromRoom({
    host: params.user,
    mode: cleanMode,
    isPublic: true,
    preferredSide: params.preferredSide,
  });
}

export async function findCarromRoomByCode(roomCode: string): Promise<CarromRoom | null> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return null;
  try {
    const q = query(collection(db, ROOMS_COLLECTION), where('roomCode', '==', cleanCode), limit(5));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const target = snap.docs.find((d) => d.data().status === 'waiting') || snap.docs[0];
    return { ...(target.data() as CarromRoom), id: target.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ROOMS_COLLECTION);
  }
}

export async function joinCarromRoom(
  room: CarromRoom,
  user: { uid: string; name: string; avatar: string; avatarKey?: string }
): Promise<CarromRoom> {
  const ref = doc(db, ROOMS_COLLECTION, room.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Carrom room not found.');
  }
  const currentData = snap.data() as CarromRoom;
  const maxAllowed = Math.min(3, Math.max(2, currentData.maxPlayers || 2)) as 2 | 3;

  if (currentData.players.some((p) => p.uid === user.uid)) {
    return currentData;
  }
  if (currentData.players.length >= maxAllowed) {
    throw new Error('Carrom room is full (max 3 players).');
  }

  const nextSeat = currentData.players.length as 0 | 1 | 2;
  const assignedTeam: CarromTeam = nextSeat % 2 === 0 ? 'w' : 'b';
  const hostSide: CarromSide = currentData.players[0]?.side || 'south';
  const sideSeq = getSideSequenceStartingAt(hostSide, maxAllowed);
  const assignedSide: CarromSide = sideSeq[nextSeat] || 'north';

  const newPlayer: CarromPlayer = {
    uid: user.uid,
    name: (user.name || 'Scholar').slice(0, 100),
    avatar: (user.avatar || '').slice(0, 500),
    ...(user.avatarKey ? { avatarKey: user.avatarKey } : {}),
    team: assignedTeam,
    seat: nextSeat,
    side: assignedSide,
    isComputer: false,
  };

  const updatedPlayers = [...currentData.players, newPlayer];
  const nextParticipantUids = Array.from(new Set([...currentData.participantUids, user.uid]));
  const canStart = updatedPlayers.length >= maxAllowed;
  const nowIso = new Date().toISOString();

  const updatedScores: Record<string, number> = {
    ...(currentData.gameState.playerScores || {}),
    [user.uid]: 0,
  };

  const updatedGameState: CarromGameState = {
    ...currentData.gameState,
    players: updatedPlayers,
    playerScores: updatedScores,
    status: canStart ? 'active' : 'waiting',
    lastAction: canStart
      ? `${user.name} joined! Match started — ${updatedPlayers[0]?.name || 'Host'} breaks first.`
      : `${user.name} joined (${assignedSide.toUpperCase()} edge). Waiting for 1 more player...`,
  };

  const updates: Partial<CarromRoom> = {
    players: updatedPlayers,
    participantUids: nextParticipantUids,
    gameState: updatedGameState,
    status: canStart ? 'active' : 'waiting',
    updatedAt: nowIso,
  };

  await updateDoc(ref, updates);
  return { ...currentData, ...updates } as CarromRoom;
}

export async function respondToCarromInvite(
  room: CarromRoom,
  user: { uid: string; name: string; avatar: string; avatarKey?: string },
  accept: boolean
): Promise<CarromRoom | null> {
  if (accept) {
    return await joinCarromRoom(room, user);
  }
  const nextInvitedUids = (room.invitedUids || []).filter((id) => id !== user.uid);
  await updateDoc(doc(db, ROOMS_COLLECTION, room.id), {
    invitedUid: room.invitedUid === user.uid ? '' : room.invitedUid || '',
    invitedName: room.invitedUid === user.uid ? '' : room.invitedName || '',
    invitedUids: nextInvitedUids,
    status: room.players.length >= 2 ? 'active' : 'completed',
    updatedAt: new Date().toISOString(),
    gameState: {
      ...room.gameState,
      status: room.players.length >= 2 ? 'active' : 'won',
      lastAction: `${user.name} declined the Carrom invitation.`,
    },
  });
  return null;
}

export async function invitePeerToCarromRoom(params: {
  room: CarromRoom;
  host: { uid: string; name: string; avatar: string };
  peer: { uid: string; name: string };
}): Promise<void> {
  const { room, host, peer } = params;
  const maxAllowed = Math.min(3, room.maxPlayers);
  if (room.players.length >= maxAllowed) {
    throw new Error('This Carrom room is already full.');
  }
  if (room.players.some((p) => p.uid === peer.uid)) {
    throw new Error(`${peer.name} is already seated in this room.`);
  }
  const nextInvitedUids = Array.from(
    new Set([...(room.invitedUids || []), peer.uid])
  ).slice(0, 2); // strictly at most 2 invitees (3 players max including host)

  await updateDoc(doc(db, ROOMS_COLLECTION, room.id), {
    invitedUid: peer.uid,
    invitedName: peer.name.slice(0, 100),
    invitedUids: nextInvitedUids,
    updatedAt: new Date().toISOString(),
    gameState: {
      ...room.gameState,
      lastAction: `${host.name} invited ${peer.name} to join Carrom (${room.mode.toUpperCase()}).`,
    },
  });

  await createUserNotification({
    recipientUid: peer.uid,
    senderUid: host.uid,
    senderName: host.name,
    senderAvatar: host.avatar,
    type: 'carrom_invite',
    title: `Carrom Challenge from ${host.name}`,
    message: `${host.name} invited you to Carrom Room ${room.roomCode} (${room.mode.toUpperCase()}).`,
    actionView: 'chess',
    referenceId: room.id,
    roomCode: room.roomCode,
  });
}

export async function startCarromRoomNow(room: CarromRoom): Promise<void> {
  if (room.players.length < 2) return;
  await updateDoc(doc(db, ROOMS_COLLECTION, room.id), {
    status: 'active',
    updatedAt: new Date().toISOString(),
    gameState: {
      ...room.gameState,
      status: 'active',
      lastAction: `Host started the Carrom match with ${room.players.length} players!`,
    },
  });
}

export async function cancelCarromRoom(roomId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, ROOMS_COLLECTION, roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${ROOMS_COLLECTION}/${roomId}`);
  }
}

export async function submitCarromShotResult(
  roomId: string,
  nextState: CarromGameState
): Promise<void> {
  const hasWon = nextState.status === 'won';
  await updateDoc(doc(db, ROOMS_COLLECTION, roomId), {
    gameState: nextState,
    status: hasWon ? 'completed' : 'active',
    updatedAt: new Date().toISOString(),
  });
}

export async function saveCompletedCarromMatch(
  record: Omit<CarromMatchRecord, 'id'>
): Promise<void> {
  const id = `carrom_hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, HISTORY_COLLECTION, id), { id, ...record });
}

export async function createRematchCarromRoom(
  prevRoom: CarromRoom,
  initiator: { uid: string; name: string; avatar: string; avatarKey?: string }
): Promise<CarromRoom> {
  if (prevRoom.rematchRoomId) {
    const existing = await getDoc(doc(db, ROOMS_COLLECTION, prevRoom.rematchRoomId));
    if (existing.exists()) {
      return existing.data() as CarromRoom;
    }
  }

  const roomId = `carrom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const roomCode = generateCarromRoomCode();
  const nowIso = new Date().toISOString();
  const safePlayers = prevRoom.players.slice(0, 3);
  const participantUids = safePlayers.filter((p) => !p.isComputer).map((p) => p.uid);
  const resetScores: Record<string, number> = {};
  safePlayers.forEach((p) => {
    resetScores[p.uid] = 0;
  });

  const mode: '2p' | '3p' = prevRoom.mode === '3p' ? '3p' : '2p';
  const maxPlayers: 2 | 3 = mode === '3p' ? 3 : 2;

  const nextState: CarromGameState = {
    mode,
    players: safePlayers,
    activePlayerIndex: 0,
    turnTeam: 'w',
    coins: createInitialCarromCoins(),
    queenState: 'on_board',
    queenPendingTeam: null,
    queenPendingUid: null,
    queenCoveredByUid: null,
    scoreW: 0,
    scoreB: 0,
    playerScores: resetScores,
    status: safePlayers.length >= 2 ? 'active' : 'waiting',
    lastAction: `${initiator.name} started a Carrom rematch! ${safePlayers[0]?.name || 'Host'} breaks first.`,
    shotCount: 0,
  };

  const nextRoom: CarromRoom = {
    id: roomId,
    roomCode,
    hostUid: initiator.uid,
    hostName: initiator.name,
    hostAvatar: initiator.avatar,
    ...(initiator.avatarKey ? { hostAvatarKey: initiator.avatarKey } : {}),
    invitedUid: '',
    invitedName: '',
    participantUids,
    mode,
    maxPlayers,
    isPublic: Boolean(prevRoom.isPublic),
    players: safePlayers,
    gameState: nextState,
    rematchRoomId: '',
    status: safePlayers.length >= 2 ? 'active' : 'waiting',
    createdAt: nowIso,
    createdAtMs: Date.now(),
    updatedAt: nowIso,
  };

  await setDoc(doc(db, ROOMS_COLLECTION, roomId), nextRoom);
  try {
    await updateDoc(doc(db, ROOMS_COLLECTION, prevRoom.id), {
      rematchRoomId: roomId,
      updatedAt: nowIso,
    });
  } catch {}
  return nextRoom;
}

export function subscribeCarromRoom(
  roomId: string,
  callback: (room: CarromRoom) => void
): () => void {
  return onSnapshot(doc(db, ROOMS_COLLECTION, roomId), (snap) => {
    if (snap.exists()) {
      callback({ ...(snap.data() as CarromRoom), id: snap.id });
    }
  });
}

export function subscribeMyActiveCarromRooms(
  uid: string,
  callback: (rooms: CarromRoom[]) => void
): () => void {
  const q = query(
    collection(db, ROOMS_COLLECTION),
    where('participantUids', 'array-contains', uid),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as CarromRoom), id: d.id }))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      callback(list);
    },
    (err) => console.warn('Carrom rooms listener warning:', err)
  );
}

export function subscribePublicWaitingCarromRooms(
  callback: (rooms: CarromRoom[]) => void
): () => void {
  const q = query(
    collection(db, ROOMS_COLLECTION),
    where('status', '==', 'waiting'),
    where('isPublic', '==', true),
    limit(12)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as CarromRoom), id: d.id }))
        .filter((r) => r.players.length < r.maxPlayers)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      callback(list);
    },
    () => callback([])
  );
}

export function subscribeIncomingCarromInvites(
  uid: string,
  callback: (invites: CarromRoom[]) => void
): () => void {
  const q = query(
    collection(db, ROOMS_COLLECTION),
    where('invitedUid', '==', uid),
    where('status', '==', 'waiting')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as CarromRoom), id: d.id }))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      callback(list);
    },
    (err) => console.warn('Carrom invites listener warning:', err)
  );
}

export function subscribeCarromHistory(
  uid: string,
  callback: (history: CarromMatchRecord[]) => void
): () => void {
  const q = query(
    collection(db, HISTORY_COLLECTION),
    where('players', 'array-contains', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as CarromMatchRecord), id: d.id }))
        .sort((a, b) => b.playedAtMs - a.playedAtMs);
      callback(list);
    },
    () => callback([])
  );
}

export function subscribeAllCarromRoomsAdmin(
  callback: (rooms: CarromRoom[]) => void
): () => void {
  const q = query(collection(db, ROOMS_COLLECTION), orderBy('createdAtMs', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...(d.data() as CarromRoom), id: d.id })));
    },
    () => callback([])
  );
}

export async function deleteCarromRoomAdmin(roomId: string): Promise<void> {
  await deleteDoc(doc(db, ROOMS_COLLECTION, roomId));
}
