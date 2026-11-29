import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  writeBatch,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import { ChessMatchRecord, ChessMoveRecord, ChessRoom } from '../types';
import {
  INITIAL_FEN,
  PromotionPiece,
  executeChessMove,
  generateChessRoomCode,
} from '../utils/chessEngine';
import { createUserNotification } from './notificationService';
import { sendChatRoomMessage } from './chatRoomService';

function mapChessRoomDoc(id: string, data: any): ChessRoom {
  return {
    id,
    roomCode: data.roomCode || '',
    hostUid: data.hostUid || '',
    hostName: data.hostName || 'White',
    hostAvatar: data.hostAvatar || '',
    guestUid: data.guestUid || '',
    guestName: data.guestName || 'Opponent',
    guestAvatar: data.guestAvatar || '',
    invitedUid: data.invitedUid || '',
    participants: Array.isArray(data.participants) ? data.participants : [],
    whiteUid: data.whiteUid || '',
    blackUid: data.blackUid || '',
    fen: data.fen || INITIAL_FEN,
    pgn: data.pgn || '',
    turn: data.turn === 'b' ? 'b' : 'w',
    moveCount: typeof data.moveCount === 'number' ? data.moveCount : 0,
    lastMove: data.lastMove || undefined,
    status: data.status || 'waiting',
    winnerUid: data.winnerUid || '',
    winnerColor: data.winnerColor || '',
    resultReason: data.resultReason || '',
    drawOfferBy: data.drawOfferBy || '',
    rematchRoomId: data.rematchRoomId || '',
    sourceChatId: data.sourceChatId || '',
    timeControlSeconds:
      typeof data.timeControlSeconds === 'number' ? data.timeControlSeconds : 600,
    whiteTimeMs: typeof data.whiteTimeMs === 'number' ? data.whiteTimeMs : 600000,
    blackTimeMs: typeof data.blackTimeMs === 'number' ? data.blackTimeMs : 600000,
    lastMoveAtMs: typeof data.lastMoveAtMs === 'number' ? data.lastMoveAtMs : Date.now(),
    createdAt: data.createdAt || '',
    updatedAt: data.updatedAt || '',
  };
}

export async function createChessRoom(params: {
  host: { uid: string; name: string; avatar: string };
  invitedPeer?: { uid: string; name: string; avatar: string };
  timeControlSeconds?: number;
  hostPlaysWhite?: boolean;
  sourceChatId?: string;
}): Promise<ChessRoom> {
  const roomId = `chess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const roomCode = generateChessRoomCode();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const timeSec = params.timeControlSeconds || 600;
  const hostIsWhite = params.hostPlaysWhite !== false;

  const payload: Record<string, any> = {
    id: roomId,
    roomCode,
    hostUid: params.host.uid,
    hostName: (params.host.name || 'Host').slice(0, 100),
    hostAvatar: (params.host.avatar || '').slice(0, 500),
    guestUid: params.invitedPeer?.uid || '',
    guestName: (params.invitedPeer?.name || '').slice(0, 100),
    guestAvatar: (params.invitedPeer?.avatar || '').slice(0, 500),
    invitedUid: params.invitedPeer?.uid || '',
    participants: [params.host.uid],
    whiteUid: hostIsWhite ? params.host.uid : params.invitedPeer?.uid || '',
    blackUid: hostIsWhite ? params.invitedPeer?.uid || '' : params.host.uid,
    fen: INITIAL_FEN,
    pgn: '',
    turn: 'w',
    moveCount: 0,
    status: 'waiting',
    winnerUid: '',
    winnerColor: '',
    resultReason: '',
    drawOfferBy: '',
    rematchRoomId: '',
    sourceChatId: params.sourceChatId || '',
    timeControlSeconds: timeSec,
    whiteTimeMs: timeSec * 1000,
    blackTimeMs: timeSec * 1000,
    lastMoveAtMs: nowMs,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'chessRooms', roomId), payload);

    if (params.invitedPeer?.uid && !params.sourceChatId) {
      await createUserNotification({
        recipientUid: params.invitedPeer.uid,
        senderUid: params.host.uid,
        senderName: params.host.name,
        senderAvatar: params.host.avatar,
        type: 'chess_invite',
        title: `Chess Challenge from ${params.host.name}`,
        message: `${params.host.name} invited you to play chess (Room ${roomCode}).`,
        actionView: 'chess',
        referenceId: roomId,
        roomCode,
      });
    }

    return mapChessRoomDoc(roomId, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chessRooms/${roomId}`);
  }
}

export async function findChessRoomByCode(roomCode: string): Promise<ChessRoom | null> {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return null;
  try {
    const q = query(collection(db, 'chessRooms'), where('status', '==', 'waiting'));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const match = snap.docs.find((d) => String(d.data().roomCode || '').toUpperCase() === cleanCode);
    if (!match) return null;
    return mapChessRoomDoc(match.id, match.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'chessRooms');
  }
}

export async function joinChessRoom(
  room: ChessRoom,
  guest: { uid: string; name: string; avatar: string }
): Promise<ChessRoom> {
  if (room.status !== 'waiting' && !room.participants.includes(guest.uid)) {
    throw new Error('This chess room is no longer waiting for players.');
  }
  if (room.invitedUid && room.invitedUid !== guest.uid && room.hostUid !== guest.uid) {
    throw new Error('This private game invitation belongs to another player.');
  }
  if (room.participants.includes(guest.uid) && room.status === 'active') {
    return room;
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const participants = Array.from(new Set([room.hostUid, guest.uid]));
  const hostWasWhite = room.whiteUid === room.hostUid;
  const whiteUid = hostWasWhite ? room.hostUid : guest.uid;
  const blackUid = hostWasWhite ? guest.uid : room.hostUid;

  const updates = {
    guestUid: guest.uid,
    guestName: (guest.name || 'Challenger').slice(0, 100),
    guestAvatar: (guest.avatar || '').slice(0, 500),
    participants,
    whiteUid,
    blackUid,
    status: 'active',
    lastMoveAtMs: nowMs,
    updatedAt: nowIso,
  };

  try {
    await updateDoc(doc(db, 'chessRooms', room.id), updates);
    return { ...room, ...updates, status: 'active' };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chessRooms/${room.id}`);
  }
}

export async function rejectChessInvite(roomId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chessRooms', roomId), {
      status: 'rejected',
      resultReason: 'Invitation declined',
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chessRooms/${roomId}`);
  }
}

export async function cancelChessInvite(roomId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chessRooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chessRooms/${roomId}`);
  }
}

export function subscribeChessRoom(
  roomId: string,
  onUpdate: (room: ChessRoom | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'chessRooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapChessRoomDoc(snap.id, snap.data()));
    },
    (error) => {
      console.warn('Chess room listener warning:', error);
    }
  );
}

export function subscribeChessMoves(
  roomId: string,
  onUpdate: (moves: ChessMoveRecord[]) => void
): () => void {
  const q = query(collection(db, 'chessRooms', roomId, 'moves'), orderBy('moveNumber', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const moves: ChessMoveRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: d.id,
          moveNumber: data.moveNumber || 0,
          color: data.color === 'b' ? 'b' : 'w',
          from: data.from || '',
          to: data.to || '',
          san: data.san || '',
          fenAfter: data.fenAfter || '',
          promotion: data.promotion || undefined,
          playedByUid: data.playedByUid || '',
          createdAtMs: data.createdAtMs || 0,
        };
      });
      onUpdate(moves);
    },
    (error) => {
      console.warn('Chess moves listener warning:', error);
    }
  );
}

export function subscribeIncomingChessInvites(
  uid: string,
  onUpdate: (rooms: ChessRoom[]) => void
): () => void {
  const q = query(
    collection(db, 'chessRooms'),
    where('invitedUid', '==', uid),
    where('status', '==', 'waiting')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const invites = snapshot.docs
        .map((d) => mapChessRoomDoc(d.id, d.data()))
        .filter((r) => r.hostUid !== uid)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(invites);
    },
    (error) => {
      console.warn('Chess invites listener warning:', error);
    }
  );
}

export function subscribeMyActiveChessRooms(
  uid: string,
  onUpdate: (rooms: ChessRoom[]) => void
): () => void {
  const q = query(collection(db, 'chessRooms'), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const rooms = snapshot.docs
        .map((d) => mapChessRoomDoc(d.id, d.data()))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
        .slice(0, 15);
      onUpdate(rooms);
    },
    (error) => {
      console.warn('Active chess rooms listener warning:', error);
    }
  );
}

export async function postResultToLinkedChat(
  room: ChessRoom,
  sender: { uid: string; name: string; avatar: string },
  resultSummary: string
): Promise<void> {
  if (!room.sourceChatId) return;
  try {
    const snap = await getDoc(doc(db, 'chatRooms', room.sourceChatId));
    if (!snap.exists()) return;
    const chatRoom = { id: snap.id, ...(snap.data() as any) };
    await sendChatRoomMessage({
      room: chatRoom,
      sender,
      text: resultSummary,
      options: {
        messageType: 'chess_result',
        chessRoomId: room.id,
        chessRoomCode: room.roomCode,
        skipNotification: true,
      },
    });
  } catch {
    // Non-fatal if linked chat room cannot be updated
  }
}

export async function saveCompletedChessMatch(
  match: Omit<ChessMatchRecord, 'id'>
): Promise<void> {
  const matchId = match.roomId
    ? `match_${match.roomId}`
    : `match_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'chessHistory', matchId), {
      id: matchId,
      ...match,
      whiteName: match.whiteName.slice(0, 100),
      blackName: match.blackName.slice(0, 100),
      reason: match.reason.slice(0, 250),
      finalFen: match.finalFen.slice(0, 200),
    });
  } catch (err) {
    console.warn('Save chess match history note:', err);
  }
}

export function subscribeUserChessHistory(
  uid: string,
  onUpdate: (matches: ChessMatchRecord[]) => void
): () => void {
  const q = query(collection(db, 'chessHistory'), where('players', 'array-contains', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChessMatchRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            roomId: data.roomId || undefined,
            mode: data.mode || 'multiplayer',
            difficulty: data.difficulty || undefined,
            players: Array.isArray(data.players) ? data.players : [],
            whiteUid: data.whiteUid || undefined,
            whiteName: data.whiteName || 'White',
            blackUid: data.blackUid || undefined,
            blackName: data.blackName || 'Black',
            winnerColor: data.winnerColor || 'draw',
            winnerName: data.winnerName || 'Draw',
            status: data.status || 'completed',
            reason: data.reason || '',
            moveCount: typeof data.moveCount === 'number' ? data.moveCount : 0,
            finalFen: data.finalFen || INITIAL_FEN,
            playedAt: data.playedAt || '',
            playedAtMs: typeof data.playedAtMs === 'number' ? data.playedAtMs : 0,
          };
        })
        .sort((a, b) => b.playedAtMs - a.playedAtMs)
        .slice(0, 30);
      onUpdate(list);
    },
    (error) => {
      console.warn('Chess history listener warning:', error);
    }
  );
}

export async function submitMultiplayerChessMove(
  room: ChessRoom,
  player: { uid: string; name: string; avatar: string },
  moveInput: { from: string; to: string; promotion?: PromotionPiece }
): Promise<{ ok: boolean; error?: string }> {
  if (room.status !== 'active') {
    return { ok: false, error: 'Game is not currently active.' };
  }
  const expectedUid = room.turn === 'w' ? room.whiteUid : room.blackUid;
  if (player.uid !== expectedUid) {
    return { ok: false, error: 'Wait for your turn.' };
  }

  const result = executeChessMove(room.fen, moveInput, room.pgn);
  if (!result.ok) {
    return { ok: false, error: result.error || 'Illegal move.' };
  }

  const nowMs = Date.now();
  const nowIso = new Date().toISOString();
  const elapsedMs = room.moveCount > 0 ? Math.max(0, nowMs - (room.lastMoveAtMs || nowMs)) : 0;
  const nextWhiteTime =
    room.turn === 'w' ? Math.max(0, room.whiteTimeMs - elapsedMs) : room.whiteTimeMs;
  const nextBlackTime =
    room.turn === 'b' ? Math.max(0, room.blackTimeMs - elapsedMs) : room.blackTimeMs;

  const movedColor = room.turn;
  const nextMoveNumber = room.moveCount + 1;
  const moveId = `mv_${String(nextMoveNumber).padStart(4, '0')}`;

  const winnerUid =
    result.winnerColor === 'w'
      ? room.whiteUid
      : result.winnerColor === 'b'
      ? room.blackUid
      : '';

  const batch = writeBatch(db);
  batch.set(doc(db, 'chessRooms', room.id, 'moves', moveId), {
    moveNumber: nextMoveNumber,
    color: movedColor,
    from: result.from,
    to: result.to,
    san: result.san,
    fenAfter: result.fen,
    promotion: result.promotion || '',
    playedByUid: player.uid,
    createdAtMs: nowMs,
  });

  batch.update(doc(db, 'chessRooms', room.id), {
    fen: result.fen,
    pgn: result.pgn,
    turn: result.turn,
    moveCount: nextMoveNumber,
    lastMove: {
      from: result.from,
      to: result.to,
      san: result.san,
      color: movedColor,
      captured: result.captured || '',
    },
    status: result.status,
    winnerUid,
    winnerColor: result.winnerColor,
    resultReason: result.reason,
    drawOfferBy: '',
    whiteTimeMs: nextWhiteTime,
    blackTimeMs: nextBlackTime,
    lastMoveAtMs: nowMs,
    updatedAt: nowIso,
  });

  try {
    await batch.commit();

    if (result.status !== 'active') {
      const whiteName = room.whiteUid === room.hostUid ? room.hostName : room.guestName;
      const blackName = room.blackUid === room.hostUid ? room.hostName : room.guestName;
      const winnerName =
        result.winnerColor === 'w'
          ? whiteName
          : result.winnerColor === 'b'
          ? blackName
          : 'Draw';

      await saveCompletedChessMatch({
        roomId: room.id,
        mode: 'multiplayer',
        players: room.participants,
        whiteUid: room.whiteUid,
        whiteName,
        blackUid: room.blackUid,
        blackName,
        winnerColor: result.winnerColor === '' ? 'draw' : result.winnerColor,
        winnerName,
        status: result.status,
        reason: result.reason,
        moveCount: nextMoveNumber,
        finalFen: result.fen,
        playedAt: nowIso,
        playedAtMs: nowMs,
      });

      await postResultToLinkedChat(
        room,
        player,
        `Chess Match Result (${room.roomCode}): ${result.reason}`
      );
    }
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chessRooms/${room.id}`);
  }
}

export async function resignChessRoom(
  room: ChessRoom,
  player: { uid: string; name: string; avatar: string }
): Promise<void> {
  if (room.status !== 'active') return;
  const resigningColor = player.uid === room.whiteUid ? 'w' : 'b';
  const winnerColor: 'w' | 'b' = resigningColor === 'w' ? 'b' : 'w';
  const winnerUid = winnerColor === 'w' ? room.whiteUid : room.blackUid;
  const whiteName = room.whiteUid === room.hostUid ? room.hostName : room.guestName;
  const blackName = room.blackUid === room.hostUid ? room.hostName : room.guestName;
  const winnerName = winnerColor === 'w' ? whiteName : blackName;
  const reason = `${player.name} resigned. ${winnerName} wins.`;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  try {
    await updateDoc(doc(db, 'chessRooms', room.id), {
      status: 'resigned',
      winnerUid,
      winnerColor,
      resultReason: reason,
      drawOfferBy: '',
      updatedAt: nowIso,
    });

    await saveCompletedChessMatch({
      roomId: room.id,
      mode: 'multiplayer',
      players: room.participants,
      whiteUid: room.whiteUid,
      whiteName,
      blackUid: room.blackUid,
      blackName,
      winnerColor,
      winnerName,
      status: 'resigned',
      reason,
      moveCount: room.moveCount,
      finalFen: room.fen,
      playedAt: nowIso,
      playedAtMs: nowMs,
    });

    await postResultToLinkedChat(room, player, `Chess Match Result (${room.roomCode}): ${reason}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chessRooms/${room.id}`);
  }
}

export async function offerChessDraw(roomId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chessRooms', roomId), {
      drawOfferBy: uid,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chessRooms/${roomId}`);
  }
}

export async function respondToDrawOffer(
  room: ChessRoom,
  responder: { uid: string; name: string; avatar: string },
  accept: boolean
): Promise<void> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  try {
    if (!accept) {
      await updateDoc(doc(db, 'chessRooms', room.id), {
        drawOfferBy: '',
        updatedAt: nowIso,
      });
      return;
    }

    const reason = 'Draw agreed by mutual consent.';
    const whiteName = room.whiteUid === room.hostUid ? room.hostName : room.guestName;
    const blackName = room.blackUid === room.hostUid ? room.hostName : room.guestName;

    await updateDoc(doc(db, 'chessRooms', room.id), {
      status: 'draw',
      winnerUid: '',
      winnerColor: 'draw',
      resultReason: reason,
      drawOfferBy: '',
      updatedAt: nowIso,
    });

    await saveCompletedChessMatch({
      roomId: room.id,
      mode: 'multiplayer',
      players: room.participants,
      whiteUid: room.whiteUid,
      whiteName,
      blackUid: room.blackUid,
      blackName,
      winnerColor: 'draw',
      winnerName: 'Draw',
      status: 'draw',
      reason,
      moveCount: room.moveCount,
      finalFen: room.fen,
      playedAt: nowIso,
      playedAtMs: nowMs,
    });

    await postResultToLinkedChat(
      room,
      responder,
      `Chess Match Result (${room.roomCode}): ${reason}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chessRooms/${room.id}`);
  }
}

export async function claimChessTimeout(
  room: ChessRoom,
  loserColor: 'w' | 'b',
  reporter: { uid: string; name: string; avatar: string }
): Promise<void> {
  if (room.status !== 'active') return;
  const winnerColor: 'w' | 'b' = loserColor === 'w' ? 'b' : 'w';
  const winnerUid = winnerColor === 'w' ? room.whiteUid : room.blackUid;
  const whiteName = room.whiteUid === room.hostUid ? room.hostName : room.guestName;
  const blackName = room.blackUid === room.hostUid ? room.hostName : room.guestName;
  const winnerName = winnerColor === 'w' ? whiteName : blackName;
  const reason = `Time expired for ${loserColor === 'w' ? 'White' : 'Black'}. ${winnerName} wins!`;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  try {
    await updateDoc(doc(db, 'chessRooms', room.id), {
      status: 'timeout',
      winnerUid,
      winnerColor,
      resultReason: reason,
      whiteTimeMs: loserColor === 'w' ? 0 : room.whiteTimeMs,
      blackTimeMs: loserColor === 'b' ? 0 : room.blackTimeMs,
      updatedAt: nowIso,
    });

    await saveCompletedChessMatch({
      roomId: room.id,
      mode: 'multiplayer',
      players: room.participants,
      whiteUid: room.whiteUid,
      whiteName,
      blackUid: room.blackUid,
      blackName,
      winnerColor,
      winnerName,
      status: 'timeout',
      reason,
      moveCount: room.moveCount,
      finalFen: room.fen,
      playedAt: nowIso,
      playedAtMs: nowMs,
    });

    await postResultToLinkedChat(room, reporter, `Chess Match Result (${room.roomCode}): ${reason}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chessRooms/${room.id}`);
  }
}

export async function createRematchChessRoom(
  prevRoom: ChessRoom,
  requester: { uid: string; name: string; avatar: string }
): Promise<ChessRoom> {
  const opponentUid = prevRoom.participants.find((id) => id !== requester.uid) || '';
  const opponentName = opponentUid === prevRoom.hostUid ? prevRoom.hostName : prevRoom.guestName;
  const opponentAvatar =
    opponentUid === prevRoom.hostUid ? prevRoom.hostAvatar : prevRoom.guestAvatar;

  // Swap colors from previous game!
  const requesterWasWhite = prevRoom.whiteUid === requester.uid;
  const newRoom = await createChessRoom({
    host: requester,
    invitedPeer: opponentUid
      ? { uid: opponentUid, name: opponentName, avatar: opponentAvatar }
      : undefined,
    timeControlSeconds: prevRoom.timeControlSeconds,
    hostPlaysWhite: !requesterWasWhite,
    sourceChatId: prevRoom.sourceChatId || undefined,
  });

  try {
    await updateDoc(doc(db, 'chessRooms', prevRoom.id), {
      rematchRoomId: newRoom.id,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Link rematch non-critically
  }

  return newRoom;
}
