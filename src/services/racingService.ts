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
  CAR_COLOR_ORDER,
  CarColorId,
  createInitialRacerState,
  RACE_DISTANCE_METERS,
  RacerLiveState,
  RacingCircuitId,
  RacingPlayerMeta,
  validateRaceRoomJoin,
} from '../utils/racingEngine';
import { createUserNotification } from './notificationService';

export type RacingRoomStatus = 'waiting' | 'countdown' | 'racing' | 'completed';

export interface RacingRoom {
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
  maxPlayers: number;
  trackSeed: number;
  trackDistance: number;
  circuitId?: RacingCircuitId;
  totalLaps?: number;
  players: RacingPlayerMeta[];
  status: RacingRoomStatus;
  countdownEndsAtMs?: number;
  raceStartedAtMs?: number;
  winnerUid?: string;
  winnerName?: string;
  rematchRoomId?: string;
  createdAt: string;
  createdAtMs: number;
  updatedAt?: string;
}

export interface RacingRacerDoc extends RacerLiveState {
  roomId: string;
  participantUids: string[];
}

export interface RacingMatchRecord {
  id: string;
  roomId: string;
  players: string[];
  playerNames: string[];
  winnerUid: string;
  winnerName: string;
  trackDistance: number;
  playedAtMs: number;
}

const ROOMS_COLLECTION = 'racing_rooms';
const HISTORY_COLLECTION = 'racing_history';

export function generateRacingRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function generateTrackSeed(): number {
  return Math.floor(100000 + Math.random() * 899999);
}

export async function createRacingRoom(params: {
  host: { uid: string; name: string; avatar: string; avatarKey?: string };
  invitedPeer?: { uid: string; name: string; avatar: string; avatarKey?: string };
  maxPlayers?: number;
  preferredColor?: CarColorId;
  circuitId?: RacingCircuitId;
  totalLaps?: number;
}): Promise<RacingRoom> {
  const roomId = `race_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const roomCode = generateRacingRoomCode();
  const maxPlayers = Math.max(2, Math.min(4, params.maxPlayers || 4));
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const hostColor: CarColorId = params.preferredColor || CAR_COLOR_ORDER[0];
  const circuitId: RacingCircuitId = params.circuitId || 'coastal';
  const totalLaps = Math.max(1, Math.min(3, params.totalLaps || 1));

  const hostPlayer: RacingPlayerMeta = {
    uid: params.host.uid,
    name: (params.host.name || 'Driver 1').slice(0, 100),
    avatar: (params.host.avatar || '').slice(0, 500),
    ...(params.host.avatarKey ? { avatarKey: params.host.avatarKey.slice(0, 64) } : {}),
    color: hostColor,
    seat: 0,
    isReady: true,
    joinedAtMs: nowMs,
  };

  const room: RacingRoom = {
    id: roomId,
    roomCode,
    hostUid: params.host.uid,
    hostName: hostPlayer.name,
    hostAvatar: hostPlayer.avatar,
    ...(hostPlayer.avatarKey ? { hostAvatarKey: hostPlayer.avatarKey } : {}),
    invitedUid: params.invitedPeer?.uid || '',
    invitedName: (params.invitedPeer?.name || '').slice(0, 100),
    invitedUids: params.invitedPeer?.uid ? [params.invitedPeer.uid] : [],
    participantUids: [params.host.uid],
    maxPlayers,
    trackSeed: generateTrackSeed(),
    trackDistance: circuitId === 'speedway' ? 1000 * totalLaps : circuitId === 'hairpin' ? 900 * totalLaps : RACE_DISTANCE_METERS,
    circuitId,
    totalLaps,
    players: [hostPlayer],
    status: 'waiting',
    winnerUid: '',
    winnerName: '',
    rematchRoomId: '',
    createdAt: nowIso,
    createdAtMs: nowMs,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, ROOMS_COLLECTION, roomId), room);

    if (params.invitedPeer?.uid && params.invitedPeer.uid !== params.host.uid) {
      await createUserNotification({
        recipientUid: params.invitedPeer.uid,
        senderUid: params.host.uid,
        senderName: hostPlayer.name,
        senderAvatar: hostPlayer.avatar,
        type: 'racing_invite',
        title: `Race Challenge from ${hostPlayer.name}`,
        message: `${hostPlayer.name} invited you to a 2D Multiplayer Car Race (Room ${roomCode}).`,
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

export async function findRacingRoomByCode(roomCode: string): Promise<RacingRoom | null> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return null;
  try {
    const q = query(collection(db, ROOMS_COLLECTION), where('roomCode', '==', cleanCode), limit(5));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const target = snap.docs.find((d) => d.data().status === 'waiting') || snap.docs[0];
    return { ...(target.data() as RacingRoom), id: target.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ROOMS_COLLECTION);
  }
}

export async function joinRacingRoom(
  room: RacingRoom,
  user: { uid: string; name: string; avatar: string; avatarKey?: string }
): Promise<RacingRoom> {
  const ref = doc(db, ROOMS_COLLECTION, room.id);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Race room not found or closed.');
  }
  const currentData = { ...(snap.data() as RacingRoom), id: snap.id };

  const validation = validateRaceRoomJoin({
    uid: user.uid,
    participantUids: currentData.participantUids || [],
    maxPlayers: currentData.maxPlayers,
    status: currentData.status,
  });

  if (!validation.allowed) {
    throw new Error(validation.error || 'Unable to join race room.');
  }
  if (validation.isReconnect) {
    return currentData;
  }

  const usedSeats = new Set(currentData.players.map((p) => p.seat));
  const nextSeat = ([0, 1, 2, 3].find((s) => !usedSeats.has(s as 0 | 1 | 2 | 3)) ??
    currentData.players.length) as 0 | 1 | 2 | 3;

  const usedColors = new Set(currentData.players.map((p) => p.color));
  const assignedColor: CarColorId =
    CAR_COLOR_ORDER.find((c) => !usedColors.has(c)) || CAR_COLOR_ORDER[nextSeat % 4];

  const newPlayer: RacingPlayerMeta = {
    uid: user.uid,
    name: (user.name || `Driver ${nextSeat + 1}`).slice(0, 100),
    avatar: (user.avatar || '').slice(0, 500),
    ...(user.avatarKey ? { avatarKey: user.avatarKey.slice(0, 64) } : {}),
    color: assignedColor,
    seat: nextSeat,
    isReady: false,
    joinedAtMs: Date.now(),
  };

  const updatedPlayers = [...currentData.players, newPlayer];
  const nextParticipantUids = Array.from(new Set([...currentData.participantUids, user.uid]));
  const nowIso = new Date().toISOString();

  const updates: Partial<RacingRoom> = {
    players: updatedPlayers,
    participantUids: nextParticipantUids,
    updatedAt: nowIso,
  };

  await updateDoc(ref, updates);
  return { ...currentData, ...updates } as RacingRoom;
}

export async function respondToRacingInvite(
  room: RacingRoom,
  user: { uid: string; name: string; avatar: string; avatarKey?: string },
  accept: boolean
): Promise<RacingRoom | null> {
  if (accept) {
    return await joinRacingRoom(room, user);
  }
  const nextInvitedUids = (room.invitedUids || []).filter((id) => id !== user.uid);
  await updateDoc(doc(db, ROOMS_COLLECTION, room.id), {
    invitedUid: room.invitedUid === user.uid ? '' : room.invitedUid || '',
    invitedName: room.invitedUid === user.uid ? '' : room.invitedName || '',
    invitedUids: nextInvitedUids,
    updatedAt: new Date().toISOString(),
  });
  return null;
}

export async function invitePeerToRacingRoom(params: {
  room: RacingRoom;
  host: { uid: string; name: string; avatar: string };
  peer: { uid: string; name: string };
}): Promise<void> {
  const { room, host, peer } = params;
  if (room.status !== 'waiting') {
    throw new Error('Invites can only be sent before the race starts.');
  }
  if (room.players.length >= room.maxPlayers) {
    throw new Error('This race room is already full.');
  }
  if (room.players.some((p) => p.uid === peer.uid)) {
    throw new Error(`${peer.name} is already in this race room.`);
  }
  const nextInvitedUids = Array.from(
    new Set([...(room.invitedUids || []), peer.uid])
  ).slice(0, 4);

  await updateDoc(doc(db, ROOMS_COLLECTION, room.id), {
    invitedUid: peer.uid,
    invitedName: peer.name.slice(0, 100),
    invitedUids: nextInvitedUids,
    updatedAt: new Date().toISOString(),
  });

  await createUserNotification({
    recipientUid: peer.uid,
    senderUid: host.uid,
    senderName: host.name,
    senderAvatar: host.avatar,
    type: 'racing_invite',
    title: `Race Challenge from ${host.name}`,
    message: `${host.name} invited you to join Car Racing Room ${room.roomCode}.`,
    actionView: 'chess',
    referenceId: room.id,
    roomCode: room.roomCode,
  });
}

export async function toggleRacingPlayerReady(
  roomId: string,
  uid: string,
  isReady: boolean
): Promise<void> {
  const ref = doc(db, ROOMS_COLLECTION, roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const room = snap.data() as RacingRoom;
  if (room.status !== 'waiting') return;

  const updatedPlayers = room.players.map((p) =>
    p.uid === uid ? { ...p, isReady } : p
  );
  await updateDoc(ref, {
    players: updatedPlayers,
    updatedAt: new Date().toISOString(),
  });
}

export async function changeRacingPlayerColor(
  roomId: string,
  uid: string,
  color: CarColorId
): Promise<void> {
  const ref = doc(db, ROOMS_COLLECTION, roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const room = snap.data() as RacingRoom;
  if (room.status !== 'waiting') return;

  const takenByOther = room.players.some((p) => p.uid !== uid && p.color === color);
  if (takenByOther) {
    throw new Error('Another driver already picked that car color.');
  }

  const updatedPlayers = room.players.map((p) =>
    p.uid === uid ? { ...p, color } : p
  );
  await updateDoc(ref, {
    players: updatedPlayers,
    updatedAt: new Date().toISOString(),
  });
}

export async function leaveRacingWaitingRoom(roomId: string, uid: string): Promise<void> {
  const ref = doc(db, ROOMS_COLLECTION, roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const room = snap.data() as RacingRoom;
  if (room.status !== 'waiting') return;

  if (room.hostUid === uid) {
    await deleteDoc(ref);
    return;
  }

  const updatedPlayers = room.players.filter((p) => p.uid !== uid);
  const nextParticipantUids = room.participantUids.filter((id) => id !== uid);
  await updateDoc(ref, {
    players: updatedPlayers,
    participantUids: nextParticipantUids,
    updatedAt: new Date().toISOString(),
  });
}

export async function cancelRacingRoom(roomId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, ROOMS_COLLECTION, roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${ROOMS_COLLECTION}/${roomId}`);
  }
}

export async function startRacingCountdown(roomId: string): Promise<void> {
  const ref = doc(db, ROOMS_COLLECTION, roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error('Race room no longer exists.');
  }
  const room = snap.data() as RacingRoom;
  if (room.status !== 'waiting') return;
  if (room.players.length < 2) {
    throw new Error('At least 2 real players must join before starting.');
  }

  const nowMs = Date.now();
  const countdownEndsAtMs = nowMs + 3400;
  await updateDoc(ref, {
    status: 'countdown',
    countdownEndsAtMs,
    raceStartedAtMs: countdownEndsAtMs,
    updatedAt: new Date().toISOString(),
  });
}

export async function activateRacingSession(roomId: string): Promise<void> {
  const ref = doc(db, ROOMS_COLLECTION, roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const room = snap.data() as RacingRoom;
  if (room.status !== 'countdown') return;

  await updateDoc(ref, {
    status: 'racing',
    updatedAt: new Date().toISOString(),
  });
}

export async function seedInitialRacerDoc(
  room: RacingRoom,
  player: RacingPlayerMeta
): Promise<void> {
  const initial = createInitialRacerState(player, Date.now());
  await upsertRacerTelemetry(room.id, room.participantUids, initial);
}

export async function upsertRacerTelemetry(
  roomId: string,
  participantUids: string[],
  state: RacerLiveState
): Promise<void> {
  const payload: RacingRacerDoc = {
    uid: state.uid,
    roomId,
    participantUids,
    name: (state.name || 'Driver').slice(0, 100),
    avatar: (state.avatar || '').slice(0, 500),
    ...(state.avatarKey ? { avatarKey: state.avatarKey.slice(0, 64) } : {}),
    color: state.color,
    seat: Math.max(0, Math.min(3, Math.round(state.seat))) as 0 | 1 | 2 | 3,
    x: Math.max(0, Math.min(1, Number(state.x.toFixed(4)))),
    distance: Math.max(0, Math.min(5000, Number(state.distance.toFixed(2)))),
    speedMps: Math.max(0, Math.min(150, Number(state.speedMps.toFixed(2)))),
    coins: Math.max(0, Math.min(5000, Math.round(state.coins))),
    hits: Math.max(0, Math.min(500, Math.round(state.hits))),
    boostUntilMs: state.boostUntilMs || 0,
    stunUntilMs: state.stunUntilMs || 0,
    finishedAtMs: state.finishedAtMs ?? null,
    lastHeartbeatMs: state.lastHeartbeatMs || Date.now(),
  };

  try {
    await setDoc(doc(db, ROOMS_COLLECTION, roomId, 'racers', state.uid), payload);
  } catch (err) {
    console.warn('Racing telemetry sync note:', err);
  }
}

export async function completeRacingRoom(
  roomId: string,
  winnerUid: string,
  winnerName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, ROOMS_COLLECTION, roomId), {
      status: 'completed',
      winnerUid: winnerUid.slice(0, 128),
      winnerName: (winnerName || 'Champion').slice(0, 100),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Complete racing room note:', err);
  }
}

export async function saveCompletedRacingMatch(
  record: Omit<RacingMatchRecord, 'id'>
): Promise<void> {
  const id = `race_hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, HISTORY_COLLECTION, id), { id, ...record });
  } catch (err) {
    console.warn('Save racing history note:', err);
  }
}

export async function createRematchRacingRoom(
  prevRoom: RacingRoom,
  initiator: { uid: string; name: string; avatar: string; avatarKey?: string }
): Promise<RacingRoom> {
  if (prevRoom.rematchRoomId) {
    const existing = await getDoc(doc(db, ROOMS_COLLECTION, prevRoom.rematchRoomId));
    if (existing.exists()) {
      return { ...(existing.data() as RacingRoom), id: existing.id };
    }
  }

  const roomId = `race_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const roomCode = generateRacingRoomCode();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const rematchPlayers: RacingPlayerMeta[] = prevRoom.players.map((p, idx) => ({
    ...p,
    seat: idx as 0 | 1 | 2 | 3,
    isReady: true,
    joinedAtMs: nowMs,
  }));
  const participantUids = rematchPlayers.map((p) => p.uid);

  const nextRoom: RacingRoom = {
    id: roomId,
    roomCode,
    hostUid: initiator.uid,
    hostName: (initiator.name || 'Host').slice(0, 100),
    hostAvatar: (initiator.avatar || '').slice(0, 500),
    ...(initiator.avatarKey ? { hostAvatarKey: initiator.avatarKey.slice(0, 64) } : {}),
    invitedUid: '',
    invitedName: '',
    invitedUids: [],
    participantUids,
    maxPlayers: prevRoom.maxPlayers,
    trackSeed: generateTrackSeed(),
    trackDistance: prevRoom.trackDistance || RACE_DISTANCE_METERS,
    circuitId: prevRoom.circuitId || 'coastal',
    totalLaps: prevRoom.totalLaps || 1,
    players: rematchPlayers,
    status: 'waiting',
    winnerUid: '',
    winnerName: '',
    rematchRoomId: '',
    createdAt: nowIso,
    createdAtMs: nowMs,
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

export function subscribeRacingRoom(
  roomId: string,
  callback: (room: RacingRoom | null) => void
): () => void {
  return onSnapshot(
    doc(db, ROOMS_COLLECTION, roomId),
    (snap) => {
      if (snap.exists()) {
        callback({ ...(snap.data() as RacingRoom), id: snap.id });
      } else {
        callback(null);
      }
    },
    (err) => {
      console.warn('Racing room listener warning:', err);
    }
  );
}

export function subscribeRacingRacers(
  roomId: string,
  uid: string,
  callback: (racers: RacingRacerDoc[]) => void
): () => void {
  const q = query(
    collection(db, ROOMS_COLLECTION, roomId, 'racers'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => d.data() as RacingRacerDoc));
    },
    (err) => {
      console.warn('Racing racers listener warning:', err);
    }
  );
}

export function subscribeMyActiveRacingRooms(
  uid: string,
  callback: (rooms: RacingRoom[]) => void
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
        .map((d) => ({ ...(d.data() as RacingRoom), id: d.id }))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      callback(list);
    },
    (err) => console.warn('My racing rooms listener warning:', err)
  );
}

export function subscribeIncomingRacingInvites(
  uid: string,
  callback: (invites: RacingRoom[]) => void
): () => void {
  const q = query(
    collection(db, ROOMS_COLLECTION),
    where('invitedUids', 'array-contains', uid),
    where('status', '==', 'waiting')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as RacingRoom), id: d.id }))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      callback(list);
    },
    (err) => console.warn('Racing invites listener warning:', err)
  );
}

export function subscribeRacingHistory(
  uid: string,
  callback: (history: RacingMatchRecord[]) => void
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
        .map((d) => ({ ...(d.data() as RacingMatchRecord), id: d.id }))
        .sort((a, b) => b.playedAtMs - a.playedAtMs);
      callback(list);
    },
    () => callback([])
  );
}

export function subscribeAllRacingRoomsAdmin(
  callback: (rooms: RacingRoom[]) => void
): () => void {
  const q = query(collection(db, ROOMS_COLLECTION), orderBy('createdAtMs', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...(d.data() as RacingRoom), id: d.id })));
    },
    () => callback([])
  );
}

export async function deleteRacingRoomAdmin(roomId: string): Promise<void> {
  await deleteDoc(doc(db, ROOMS_COLLECTION, roomId));
}
