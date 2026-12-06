import {
  collection,
  db,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  onSnapshot,
  OperationType,
  query,
  runTransaction,
  setDoc,
  where,
} from '../firebase';
import { evaluateTttBoard, type TttCell } from '../utils/miniGamesEngine';

export interface TicTacToeRoomRecord {
  id: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  guestUid?: string | null;
  guestName?: string | null;
  participantUids: string[];
  board: Array<'' | 'X' | 'O'>;
  turn: 'X' | 'O';
  status: 'waiting' | 'active' | 'completed';
  winnerSymbol?: 'X' | 'O' | 'draw' | '';
  moveCount: number;
  createdAtMs: number;
  updatedAt?: string;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function createTicTacToeRoom(hostUid: string, hostName: string): Promise<TicTacToeRoomRecord> {
  const nowMs = Date.now();
  const roomCode = generateRoomCode();
  const id = `ttt_${nowMs}_${roomCode}`;
  const room: TicTacToeRoomRecord = {
    id,
    roomCode,
    hostUid,
    hostName: hostName.trim().slice(0, 100) || 'Host',
    participantUids: [hostUid],
    board: Array(9).fill(''),
    turn: 'X',
    status: 'waiting',
    winnerSymbol: '',
    moveCount: 0,
    createdAtMs: nowMs,
    updatedAt: new Date().toISOString(),
  };

  const docPath = `tictactoe_rooms/${id}`;
  try {
    await setDoc(doc(db, 'tictactoe_rooms', id), room);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
  return room;
}

export async function joinTicTacToeRoomByCode(
  roomCodeInput: string,
  guestUid: string,
  guestName: string
): Promise<TicTacToeRoomRecord> {
  const cleanCode = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanCode) throw new Error('Enter a valid room code.');

  const colPath = 'tictactoe_rooms';
  let matchDoc: TicTacToeRoomRecord | null = null;
  try {
    const q = query(
      collection(db, 'tictactoe_rooms'),
      where('status', '==', 'waiting'),
      where('roomCode', '==', cleanCode),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      matchDoc = snap.docs[0].data() as TicTacToeRoomRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }

  if (!matchDoc) {
    throw new Error(`No waiting room found for code ${cleanCode}.`);
  }

  if (matchDoc.participantUids.includes(guestUid)) {
    return matchDoc;
  }

  const roomRef = doc(db, 'tictactoe_rooms', matchDoc.id);
  const docPath = `tictactoe_rooms/${matchDoc.id}`;
  let updatedRoom: TicTacToeRoomRecord = matchDoc;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) throw new Error('Room no longer exists.');
      const cur = snap.data() as TicTacToeRoomRecord;
      if (cur.status !== 'waiting' || cur.participantUids.length >= 2) {
        throw new Error('Room is already full.');
      }
      const nextParticipants = [...cur.participantUids, guestUid];
      const nextStatus = 'active';
      const nowIso = new Date().toISOString();
      tx.update(roomRef, {
        guestUid,
        guestName: guestName.trim().slice(0, 100) || 'Player 2',
        participantUids: nextParticipants,
        status: nextStatus,
        updatedAt: nowIso,
      });
      updatedRoom = {
        ...cur,
        guestUid,
        guestName: guestName.trim().slice(0, 100) || 'Player 2',
        participantUids: nextParticipants,
        status: nextStatus,
        updatedAt: nowIso,
      };
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('full') || error.message.includes('longer exists'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return updatedRoom;
}

export function subscribeTicTacToeRoom(
  roomId: string,
  onUpdate: (room: TicTacToeRoomRecord | null) => void
): () => void {
  const docPath = `tictactoe_rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'tictactoe_rooms', roomId),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as TicTacToeRoomRecord) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  );
}

export async function makeTicTacToeRoomMove(
  roomId: string,
  playerUid: string,
  index: number
): Promise<void> {
  const roomRef = doc(db, 'tictactoe_rooms', roomId);
  const docPath = `tictactoe_rooms/${roomId}`;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as TicTacToeRoomRecord;
      if (room.status !== 'active') return;
      const mySymbol: 'X' | 'O' | null =
        room.hostUid === playerUid ? 'X' : room.guestUid === playerUid ? 'O' : null;
      if (!mySymbol || room.turn !== mySymbol) return;
      if (index < 0 || index >= 9 || room.board[index] !== '') return;

      const nextBoard = [...room.board];
      nextBoard[index] = mySymbol;
      const evalCells: TttCell[] = nextBoard.map((c) => (c === 'X' || c === 'O' ? c : null));
      const { winner } = evaluateTttBoard(evalCells);
      const nextStatus: 'active' | 'completed' = winner ? 'completed' : 'active';
      const nextTurn: 'X' | 'O' = mySymbol === 'X' ? 'O' : 'X';

      tx.update(roomRef, {
        board: nextBoard,
        turn: nextTurn,
        status: nextStatus,
        winnerSymbol: winner || '',
        moveCount: nextBoard.filter((c) => c !== '').length,
        updatedAt: new Date().toISOString(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function resetTicTacToeRoomBoard(roomId: string): Promise<void> {
  const roomRef = doc(db, 'tictactoe_rooms', roomId);
  const docPath = `tictactoe_rooms/${roomId}`;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as TicTacToeRoomRecord;
      const nextStatus = room.participantUids.length >= 2 ? 'active' : 'waiting';
      tx.update(roomRef, {
        board: Array(9).fill(''),
        turn: 'X',
        status: nextStatus,
        winnerSymbol: '',
        moveCount: 0,
        updatedAt: new Date().toISOString(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
