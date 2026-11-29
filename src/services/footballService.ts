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
import { db } from '../firebase';
import type {
  FootballCustomization,
  FootballTeamFormat,
} from '../utils/footballEngine';
import { createUserNotification } from './notificationService';

export type FootballRoomStatus = 'waiting' | 'active' | 'completed';

export interface FootballRoomPlayerMeta {
  uid: string;
  name: string;
  avatar: string;
  team: 'A' | 'B';
  seat: number;
  isReady: boolean;
  joinedAtMs: number;
}

export interface FootballRoom {
  id: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostAvatar: string;
  isPublic: boolean;
  invitedUid?: string;
  invitedName?: string;
  invitedUids?: string[];
  participantUids: string[];
  format: FootballTeamFormat;
  maxPlayers: number;
  players: FootballRoomPlayerMeta[];
  status: FootballRoomStatus;
  scoreA: number;
  scoreB: number;
  winnerUid?: string;
  winnerName?: string;
  rematchRoomId?: string;
  matchDurationSec: number;
  startedAtMs?: number;
  createdAt: string;
  createdAtMs: number;
  updatedAt?: string;
}

export interface FootballPlayerTelemetry {
  uid: string;
  roomId: string;
  participantUids: string[];
  team: 'A' | 'B';
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  animState: string;
  ballX?: number;
  ballY?: number;
  ballZ?: number;
  ballVx?: number;
  ballVy?: number;
  ballVz?: number;
  scoreA?: number;
  scoreB?: number;
  remainingSec?: number;
  lastHeartbeatMs: number;
}

export interface FootballMatchHistoryRecord {
  id: string;
  mode: 'single' | 'multiplayer' | 'tournament' | 'challenge' | 'local_2p' | 'local_3p';
  format: FootballTeamFormat;
  players: string[];
  playerNames: string[];
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winnerTeam: 'A' | 'B' | 'draw';
  playedAtMs: number;
}

export interface FootballLeaderboardScore {
  uid: string;
  name: string;
  avatar?: string;
  wins: number;
  goals: number;
  matches: number;
  points: number;
  updatedAtMs: number;
}

const ROOMS_COL = 'football_rooms';
const HISTORY_COL = 'football_history';
const SCORES_COL = 'football_scores';
const LAST_FOOTBALL_ROOM_KEY = 'nexora_last_football_room';
const CUSTOMIZATION_STORAGE_KEY = 'nexora_football_custom_v1';

export function generateFootballRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export function rememberActiveFootballRoom(roomId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (roomId) localStorage.setItem(LAST_FOOTBALL_ROOM_KEY, roomId);
    else localStorage.removeItem(LAST_FOOTBALL_ROOM_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getRememberedFootballRoomId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(LAST_FOOTBALL_ROOM_KEY);
  } catch {
    return null;
  }
}

export function loadLocalFootballCustomization(): Partial<FootballCustomization> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CUSTOMIZATION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<FootballCustomization>) : null;
  } catch {
    return null;
  }
}

export async function saveFootballCustomization(
  uid: string | undefined,
  custom: FootballCustomization,
  existingGamingStats?: Record<string, any>
): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOMIZATION_STORAGE_KEY, JSON.stringify(custom));
    } catch {
      // ignore
    }
  }
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      gamingStats: {
        ...(existingGamingStats || {}),
        footballCustomization: custom,
      },
      lastActiveAt: new Date().toISOString(),
      lastActiveAtMs: Date.now(),
    });
  } catch (err) {
    console.warn('Save football customization note:', err);
  }
}

export async function createFootballRoom(params: {
  host: { uid: string; name: string; avatar: string };
  format: FootballTeamFormat;
  isPublic: boolean;
  matchDurationSec?: number;
  invitedPeer?: { uid: string; name: string; avatar?: string };
}): Promise<FootballRoom> {
  const roomId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const roomCode = generateFootballRoomCode();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const maxPlayers = params.format === '1v1' ? 2 : 4;

  const hostMeta: FootballRoomPlayerMeta = {
    uid: params.host.uid,
    name: (params.host.name || 'Player 1').slice(0, 100),
    avatar: (params.host.avatar || '').slice(0, 500),
    team: 'A',
    seat: 0,
    isReady: true,
    joinedAtMs: nowMs,
  };

  const room: FootballRoom = {
    id: roomId,
    roomCode,
    hostUid: params.host.uid,
    hostName: hostMeta.name,
    hostAvatar: hostMeta.avatar,
    isPublic: params.isPublic,
    invitedUid: params.invitedPeer?.uid || '',
    invitedName: (params.invitedPeer?.name || '').slice(0, 100),
    invitedUids: params.invitedPeer?.uid ? [params.invitedPeer.uid] : [],
    participantUids: [params.host.uid],
    format: params.format,
    maxPlayers,
    players: [hostMeta],
    status: 'waiting',
    scoreA: 0,
    scoreB: 0,
    winnerUid: '',
    winnerName: '',
    rematchRoomId: '',
    matchDurationSec: Math.max(45, Math.min(240, params.matchDurationSec ?? 90)),
    createdAt: nowIso,
    createdAtMs: nowMs,
    updatedAt: nowIso,
  };

  await setDoc(doc(db, ROOMS_COL, roomId), room);
  rememberActiveFootballRoom(roomId);

  if (params.invitedPeer?.uid && params.invitedPeer.uid !== params.host.uid) {
    await createUserNotification({
      recipientUid: params.invitedPeer.uid,
      senderUid: params.host.uid,
      senderName: hostMeta.name,
      senderAvatar: hostMeta.avatar,
      type: 'football_invite',
      title: `3D Football Invite from ${hostMeta.name}`,
      message: `${hostMeta.name} invited you to a ${params.format} 3D Mini Football match (Code: ${roomCode}).`,
      actionView: 'chess',
      referenceId: roomId,
      roomCode,
    });
  }

  return room;
}

export async function inviteFriendToFootballRoom(params: {
  room: FootballRoom;
  host: { uid: string; name: string; avatar: string };
  peer: { uid: string; name: string };
}): Promise<void> {
  const { room, host, peer } = params;
  if (!peer.uid || peer.uid === host.uid) return;
  const nextInvited = Array.from(new Set([...(room.invitedUids || []), peer.uid])).slice(0, 4);

  await updateDoc(doc(db, ROOMS_COL, room.id), {
    invitedUid: peer.uid,
    invitedName: peer.name.slice(0, 100),
    invitedUids: nextInvited,
    updatedAt: new Date().toISOString(),
  });

  await createUserNotification({
    recipientUid: peer.uid,
    senderUid: host.uid,
    senderName: host.name,
    senderAvatar: host.avatar,
    type: 'football_invite',
    title: `3D Football Invite from ${host.name}`,
    message: `${host.name} invited you to join room ${room.roomCode} (${room.format}).`,
    actionView: 'chess',
    referenceId: room.id,
    roomCode: room.roomCode,
  });
}

export async function findFootballRoomByCode(codeRaw: string): Promise<FootballRoom | null> {
  const code = codeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) return null;
  const q = query(collection(db, ROOMS_COL), where('roomCode', '==', code), limit(4));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const waitingDoc = snap.docs.find((d) => d.data().status === 'waiting') || snap.docs[0];
  return { ...(waitingDoc.data() as FootballRoom), id: waitingDoc.id };
}

export async function joinFootballRoom(params: {
  roomId: string;
  player: { uid: string; name: string; avatar: string };
}): Promise<FootballRoom> {
  const roomRef = doc(db, ROOMS_COL, params.roomId);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) throw new Error('Match room not found.');
  const room = { ...(snap.data() as FootballRoom), id: snap.id };

  if (room.participantUids.includes(params.player.uid)) {
    rememberActiveFootballRoom(room.id);
    return room;
  }
  if (room.status !== 'waiting') {
    throw new Error('This match has already started or ended.');
  }
  if (room.players.length >= room.maxPlayers) {
    throw new Error('This room is already full.');
  }

  const teamACount = room.players.filter((p) => p.team === 'A').length;
  const teamBCount = room.players.filter((p) => p.team === 'B').length;
  const assignedTeam: 'A' | 'B' = teamBCount <= teamACount ? 'B' : 'A';

  const newMeta: FootballRoomPlayerMeta = {
    uid: params.player.uid,
    name: (params.player.name || 'Player').slice(0, 100),
    avatar: (params.player.avatar || '').slice(0, 500),
    team: assignedTeam,
    seat: room.players.length,
    isReady: true,
    joinedAtMs: Date.now(),
  };

  const nextPlayers = [...room.players, newMeta];
  const nextUids = [...room.participantUids, params.player.uid];
  const nextInvitedUids = (room.invitedUids || []).filter((id) => id !== params.player.uid);

  await updateDoc(roomRef, {
    players: nextPlayers,
    participantUids: nextUids,
    invitedUid: room.invitedUid === params.player.uid ? '' : room.invitedUid || '',
    invitedUids: nextInvitedUids,
    updatedAt: new Date().toISOString(),
  });

  rememberActiveFootballRoom(room.id);
  return {
    ...room,
    players: nextPlayers,
    participantUids: nextUids,
  };
}

export async function switchFootballRoomTeam(
  room: FootballRoom,
  uid: string,
  team: 'A' | 'B'
): Promise<FootballRoom> {
  if (room.status !== 'waiting') return room;
  const nextPlayers = room.players.map((p) => (p.uid === uid ? { ...p, team } : p));
  await updateDoc(doc(db, ROOMS_COL, room.id), {
    players: nextPlayers,
    updatedAt: new Date().toISOString(),
  });
  return {
    ...room,
    players: nextPlayers,
  };
}

export async function startFootballRoomMatch(roomId: string): Promise<void> {
  await updateDoc(doc(db, ROOMS_COL, roomId), {
    status: 'active',
    startedAtMs: Date.now(),
    updatedAt: new Date().toISOString(),
  });
}

export async function syncFootballPlayerTelemetry(
  telemetry: FootballPlayerTelemetry
): Promise<void> {
  try {
    await setDoc(doc(db, ROOMS_COL, telemetry.roomId, 'players', telemetry.uid), telemetry);
  } catch {
    // non-fatal sync drop on transient network fluctuation
  }
}

export async function finishFootballRoom(params: {
  room: FootballRoom;
  scoreA: number;
  scoreB: number;
  winnerUid?: string;
  winnerName?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, ROOMS_COL, params.room.id), {
      status: 'completed',
      scoreA: Math.max(0, Math.round(params.scoreA)),
      scoreB: Math.max(0, Math.round(params.scoreB)),
      winnerUid: params.winnerUid || '',
      winnerName: (params.winnerName || '').slice(0, 100),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Finish football room note:', err);
  }
}

export async function leaveFootballRoom(room: FootballRoom, uid: string): Promise<void> {
  rememberActiveFootballRoom(null);
  try {
    await deleteDoc(doc(db, ROOMS_COL, room.id, 'players', uid)).catch(() => {});
    if (room.hostUid === uid && room.status === 'waiting' && room.players.length <= 1) {
      await deleteDoc(doc(db, ROOMS_COL, room.id));
      return;
    }
    const nextPlayers = room.players.filter((p) => p.uid !== uid);
    const nextUids = room.participantUids.filter((id) => id !== uid);
    if (nextUids.length === 0 && room.status === 'waiting') {
      await deleteDoc(doc(db, ROOMS_COL, room.id));
      return;
    }
    await updateDoc(doc(db, ROOMS_COL, room.id), {
      players: nextPlayers,
      participantUids: nextUids.length > 0 ? nextUids : room.participantUids,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Leave football room note:', err);
  }
}

export async function declineFootballInvite(roomId: string, uid: string): Promise<void> {
  try {
    const snap = await getDoc(doc(db, ROOMS_COL, roomId));
    if (!snap.exists()) return;
    const room = snap.data() as FootballRoom;
    await updateDoc(doc(db, ROOMS_COL, roomId), {
      invitedUid: room.invitedUid === uid ? '' : room.invitedUid || '',
      invitedUids: (room.invitedUids || []).filter((id) => id !== uid),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Decline football invite note:', err);
  }
}

export async function getFootballRoomById(roomId: string): Promise<FootballRoom | null> {
  try {
    const snap = await getDoc(doc(db, ROOMS_COL, roomId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as FootballRoom), id: snap.id };
  } catch {
    return null;
  }
}

export function subscribeFootballRoom(
  roomId: string,
  onRoom: (room: FootballRoom | null) => void
): () => void {
  return onSnapshot(
    doc(db, ROOMS_COL, roomId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom({ ...(snap.data() as FootballRoom), id: snap.id });
    },
    () => {}
  );
}

export function subscribeFootballPlayers(
  roomId: string,
  onPlayers: (players: FootballPlayerTelemetry[]) => void
): () => void {
  return onSnapshot(
    collection(db, ROOMS_COL, roomId, 'players'),
    (snap) => {
      onPlayers(snap.docs.map((d) => d.data() as FootballPlayerTelemetry));
    },
    () => {}
  );
}

export function subscribePublicFootballRooms(
  onRooms: (rooms: FootballRoom[]) => void
): () => void {
  const q = query(collection(db, ROOMS_COL), where('status', '==', 'waiting'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as FootballRoom), id: d.id }))
        .filter((r) => r.isPublic && r.players.length < r.maxPlayers)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onRooms(items);
    },
    () => {}
  );
}

export function subscribeIncomingFootballInvites(
  uid: string,
  onInvites: (rooms: FootballRoom[]) => void
): () => void {
  const q = query(collection(db, ROOMS_COL), where('status', '==', 'waiting'), limit(24));
  return onSnapshot(
    q,
    (snap) => {
      const invites = snap.docs
        .map((d) => ({ ...(d.data() as FootballRoom), id: d.id }))
        .filter(
          (r) =>
            !r.participantUids.includes(uid) &&
            (r.invitedUid === uid || (r.invitedUids || []).includes(uid))
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onInvites(invites);
    },
    () => {}
  );
}

export async function recordFootballMatchHistory(
  record: Omit<FootballMatchHistoryRecord, 'id'>
): Promise<void> {
  const id = `fbh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, HISTORY_COL, id), {
      id,
      ...record,
    });
  } catch (err) {
    console.warn('Football history write note:', err);
  }
}

export function subscribeFootballHistory(
  uid: string,
  onHistory: (items: FootballMatchHistoryRecord[]) => void
): () => void {
  const q = query(
    collection(db, HISTORY_COL),
    where('players', 'array-contains', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as FootballMatchHistoryRecord), id: d.id }))
        .sort((a, b) => b.playedAtMs - a.playedAtMs);
      onHistory(items);
    },
    () => {}
  );
}

export async function submitFootballLeaderboardScore(params: {
  uid: string;
  name: string;
  avatar?: string;
  won: boolean;
  goals: number;
}): Promise<void> {
  if (!params.uid) return;
  try {
    const ref = doc(db, SCORES_COL, params.uid);
    const snap = await getDoc(ref);
    const prev = snap.exists() ? (snap.data() as FootballLeaderboardScore) : null;
    const wins = (prev?.wins || 0) + (params.won ? 1 : 0);
    const goals = (prev?.goals || 0) + Math.max(0, Math.round(params.goals));
    const matches = (prev?.matches || 0) + 1;
    const points = wins * 30 + goals * 5 + matches * 3;
    await setDoc(ref, {
      uid: params.uid,
      name: (params.name || 'NEXORA Striker').slice(0, 100),
      ...(params.avatar ? { avatar: params.avatar.slice(0, 500) } : {}),
      wins,
      goals,
      matches,
      points,
      updatedAtMs: Date.now(),
    });
  } catch (err) {
    console.warn('Football leaderboard submit note:', err);
  }
}

export function subscribeFootballLeaderboard(
  onScores: (scores: FootballLeaderboardScore[]) => void
): () => void {
  const q = query(collection(db, SCORES_COL), orderBy('points', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      onScores(snap.docs.map((d) => d.data() as FootballLeaderboardScore));
    },
    () => {}
  );
}
