import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Crown,
  Cpu,
  Copy,
  RefreshCw,
  Flag,
  Handshake,
  ArrowLeft,
  Clock,
  Send,
  MessageSquare,
  Trophy,
  Check,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { Square } from 'chess.js';
import { useApp } from '../../context/AppContext';
import {
  ChatDirectoryUser,
  ChatRoom,
  ChatRoomMessage,
  ChessMatchRecord,
  ChessMoveRecord,
  ChessRoom,
} from '../../types';
import {
  INITIAL_FEN,
  ChessDifficulty,
  PromotionPiece,
  getBoardMatrix,
  getLegalMovesForSquare,
  isPromotionRequired,
  findCheckedKingSquare,
  executeChessMove,
  extractCapturedMaterial,
  pickComputerMove,
} from '../../utils/chessEngine';
import {
  createChessRoom,
  findChessRoomByCode,
  joinChessRoom,
  rejectChessInvite,
  subscribeChessRoom,
  subscribeChessMoves,
  subscribeMyActiveChessRooms,
  saveCompletedChessMatch,
  subscribeUserChessHistory,
  submitMultiplayerChessMove,
  resignChessRoom,
  offerChessDraw,
  respondToDrawOffer,
  claimChessTimeout,
  createRematchChessRoom,
  cancelChessInvite,
} from '../../services/chessService';
import { submitGameBehaviorReport } from '../../services/gameReportService';
import {
  ensureDirectChatRoom,
  markChatRoomMessagesRead,
  sendChatRoomMessage,
  subscribeChatRoomMessages,
} from '../../services/chatRoomService';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';
import { ChessPieceSvg } from './ChessPieceSvg';
import { ChessLobby } from './ChessLobby';
import { DEFAULT_NEXORA_AVATAR } from '../../utils/authUtils';

type RightPanelTab = 'moves' | 'chat';

const DEFAULT_AVATAR = DEFAULT_NEXORA_AVATAR;

interface LocalAiGame {
  difficulty: ChessDifficulty;
  humanColor: 'w' | 'b';
  fen: string;
  pgn: string;
  turn: 'w' | 'b';
  status: 'active' | 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'timeout';
  winnerColor: 'w' | 'b' | 'draw' | '';
  resultReason: string;
  moves: Array<{ moveNumber: number; color: 'w' | 'b'; san: string; from: string; to: string }>;
  lastMove?: { from: string; to: string };
  timeControlSeconds: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastTickMs: number;
  savedToHistory: boolean;
}

function formatClockMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ChessArenaView: React.FC = () => {
  const {
    user,
    firebaseUser,
    isAuthenticated,
    signInWithGoogle,
    acceptedFriends,
    directoryUsers,
    pendingChessInvites,
    activeChessRoomId,
    setActiveChessRoomId,
  } = useApp();

  const myUid = firebaseUser?.uid || '';

  const [aiDifficulty, setAiDifficulty] = useState<ChessDifficulty>('Medium');
  const [aiHumanColor, setAiHumanColor] = useState<'w' | 'b' | 'random'>('w');
  const [timeControlSec, setTimeControlSec] = useState<number>(600);
  const [friendColorPref, setFriendColorPref] = useState<'w' | 'b'>('w');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyStatus, setLobbyStatus] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const [myRooms, setMyRooms] = useState<ChessRoom[]>([]);
  const [matchHistory, setMatchHistory] = useState<ChessMatchRecord[]>([]);
  const [guestLocalHistory, setGuestLocalHistory] = useState<ChessMatchRecord[]>([]);

  const [activeRoom, setActiveRoom] = useState<ChessRoom | null>(null);
  const [roomMoves, setRoomMoves] = useState<ChessMoveRecord[]>([]);

  const [aiGame, setAiGame] = useState<LocalAiGame | null>(null);
  const [aiThinking, setAiThinking] = useState(false);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [rightTab, setRightTab] = useState<RightPanelTab>('moves');

  const [linkedRoom, setLinkedRoom] = useState<ChatRoom | null>(null);
  const [inGameChatMsgs, setInGameChatMsgs] = useState<ChatRoomMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Stalling / Time-wasting');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const restoredOnceRef = useRef(false);
  const movesListRef = useRef<HTMLDivElement>(null);
  const chatThreadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!myUid) {
      setMyRooms([]);
      setMatchHistory([]);
      return;
    }
    const unsubRooms = subscribeMyActiveChessRooms(myUid, setMyRooms);
    const unsubHistory = subscribeUserChessHistory(myUid, setMatchHistory);
    return () => {
      unsubRooms();
      unsubHistory();
    };
  }, [myUid]);

  useEffect(() => {
    if (!activeChessRoomId || !myUid) {
      setActiveRoom(null);
      setRoomMoves([]);
      return;
    }
    setAiGame(null);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setConfirmResign(false);

    const unsubRoom = subscribeChessRoom(activeChessRoomId, setActiveRoom);
    const unsubMoves = subscribeChessMoves(activeChessRoomId, setRoomMoves);
    return () => {
      unsubRoom();
      unsubMoves();
    };
  }, [activeChessRoomId, myUid]);

  // Persist & auto-reconnect to last ongoing Chess room
  useEffect(() => {
    if (typeof window === 'undefined' || !myUid) return;
    if (activeRoom && (activeRoom.status === 'active' || activeRoom.status === 'waiting')) {
      window.localStorage.setItem('nexora_last_chess_room', activeRoom.id);
    } else if (activeRoom && activeRoom.status !== 'active' && activeRoom.status !== 'waiting') {
      const saved = window.localStorage.getItem('nexora_last_chess_room');
      if (saved === activeRoom.id) {
        window.localStorage.removeItem('nexora_last_chess_room');
      }
    }
  }, [activeRoom?.id, activeRoom?.status, myUid]);

  useEffect(() => {
    if (typeof window === 'undefined' || restoredOnceRef.current || !myUid || activeChessRoomId) return;
    const savedId = window.localStorage.getItem('nexora_last_chess_room');
    if (savedId && myRooms.some((r) => r.id === savedId && r.status === 'active')) {
      restoredOnceRef.current = true;
      setActiveChessRoomId(savedId);
    }
  }, [myUid, activeChessRoomId, myRooms, setActiveChessRoomId]);

  useEffect(() => {
    if (activeRoom && myUid) {
      setBoardFlipped(activeRoom.blackUid === myUid);
    }
  }, [activeRoom?.id, activeRoom?.blackUid, myUid]);

  useEffect(() => {
    if (!activeRoom || !myUid) {
      setLinkedRoom(null);
      setInGameChatMsgs([]);
      return;
    }
    const opponentUid = activeRoom.participants.find((id) => id !== myUid);
    if (!opponentUid) {
      setLinkedRoom(null);
      return;
    }
    const opponentName =
      opponentUid === activeRoom.hostUid ? activeRoom.hostName : activeRoom.guestName;
    const opponentAvatar =
      opponentUid === activeRoom.hostUid ? activeRoom.hostAvatar : activeRoom.guestAvatar;

    ensureDirectChatRoom(
      {
        uid: myUid,
        name: user.name,
        username: user.username,
        photoURL: user.avatar,
        grade: user.grade,
      },
      {
        uid: opponentUid,
        name: opponentName || 'Opponent',
        photoURL: opponentAvatar || '',
      }
    )
      .then((rm) => setLinkedRoom(rm))
      .catch(() => {});
  }, [activeRoom?.id, activeRoom?.participants?.length, myUid]);

  useEffect(() => {
    if (!linkedRoom || !myUid) {
      setInGameChatMsgs([]);
      return;
    }
    const unsub = subscribeChatRoomMessages(linkedRoom.id, (msgs) => {
      setInGameChatMsgs(msgs);
      if (rightTab === 'chat') {
        const unread = msgs.filter((m) => m.senderId !== myUid && !m.readBy.includes(myUid));
        if (unread.length > 0) {
          void markChatRoomMessagesRead(linkedRoom.id, myUid, unread);
        }
      }
    });
    return () => unsub();
  }, [linkedRoom?.id, myUid, rightTab]);

  useEffect(() => {
    if (movesListRef.current) {
      movesListRef.current.scrollTo({ top: movesListRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [roomMoves.length, aiGame?.moves.length]);

  useEffect(() => {
    if (chatThreadRef.current && rightTab === 'chat') {
      chatThreadRef.current.scrollTo({
        top: chatThreadRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [inGameChatMsgs.length, rightTab]);

  useEffect(() => {
    const isMpActive = activeRoom?.status === 'active';
    const isAiActive = aiGame?.status === 'active';
    if (!isMpActive && !isAiActive) return;

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);

      if (aiGame && aiGame.status === 'active' && aiGame.moves.length > 0) {
        setAiGame((prev) => {
          if (!prev || prev.status !== 'active') return prev;
          const dt = Math.max(0, current - prev.lastTickMs);
          if (dt === 0) return prev;
          const nextWhite = prev.turn === 'w' ? Math.max(0, prev.whiteTimeMs - dt) : prev.whiteTimeMs;
          const nextBlack = prev.turn === 'b' ? Math.max(0, prev.blackTimeMs - dt) : prev.blackTimeMs;
          if (nextWhite <= 0 || nextBlack <= 0) {
            const loser = nextWhite <= 0 ? 'w' : 'b';
            const winnerColor: 'w' | 'b' = loser === 'w' ? 'b' : 'w';
            const humanWon = winnerColor === prev.humanColor;
            return {
              ...prev,
              whiteTimeMs: nextWhite,
              blackTimeMs: nextBlack,
              lastTickMs: current,
              status: 'timeout',
              winnerColor,
              resultReason: `Time expired! ${humanWon ? user.name : `Computer (${prev.difficulty})`} wins.`,
            };
          }
          return {
            ...prev,
            whiteTimeMs: nextWhite,
            blackTimeMs: nextBlack,
            lastTickMs: current,
          };
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeRoom?.status, aiGame?.status, aiGame?.moves.length, user.name]);

  useEffect(() => {
    if (!aiGame || aiGame.status !== 'active') return;
    const botColor: 'w' | 'b' = aiGame.humanColor === 'w' ? 'b' : 'w';
    if (aiGame.turn !== botColor) return;

    setAiThinking(true);
    const delay = aiGame.difficulty === 'Hard' ? 420 : aiGame.difficulty === 'Medium' ? 350 : 280;
    const timeoutId = window.setTimeout(() => {
      setAiGame((prev) => {
        if (!prev || prev.status !== 'active' || prev.turn !== botColor) return prev;
        const aiMove = pickComputerMove(prev.fen, prev.difficulty);
        if (!aiMove) return prev;

        const res = executeChessMove(prev.fen, aiMove, prev.pgn);
        if (!res.ok) return prev;

        const nextMove = {
          moveNumber: prev.moves.length + 1,
          color: botColor,
          san: res.san,
          from: res.from,
          to: res.to,
        };

        return {
          ...prev,
          fen: res.fen,
          pgn: res.pgn,
          turn: res.turn,
          status: res.status,
          winnerColor: res.winnerColor,
          resultReason: res.reason,
          moves: [...prev.moves, nextMove],
          lastMove: { from: res.from, to: res.to },
          lastTickMs: Date.now(),
        };
      });
      setAiThinking(false);
    }, delay);

    return () => {
      window.clearTimeout(timeoutId);
      setAiThinking(false);
    };
  }, [aiGame?.fen, aiGame?.turn, aiGame?.status, aiGame?.difficulty, aiGame?.humanColor]);

  useEffect(() => {
    if (!aiGame || aiGame.status === 'active' || aiGame.savedToHistory) return;

    const nowIso = new Date().toISOString();
    const nowTime = Date.now();
    const whiteName = aiGame.humanColor === 'w' ? user.name : `NEXORA AI (${aiGame.difficulty})`;
    const blackName = aiGame.humanColor === 'b' ? user.name : `NEXORA AI (${aiGame.difficulty})`;
    const winnerColor = aiGame.winnerColor === '' ? 'draw' : aiGame.winnerColor;
    const winnerName =
      winnerColor === 'w' ? whiteName : winnerColor === 'b' ? blackName : 'Draw';

    const record: ChessMatchRecord = {
      id: `local_ai_${nowTime}`,
      mode: 'computer',
      difficulty: aiGame.difficulty,
      players: myUid ? [myUid] : ['guest'],
      whiteUid: aiGame.humanColor === 'w' ? myUid || 'guest' : 'ai',
      whiteName,
      blackUid: aiGame.humanColor === 'b' ? myUid || 'guest' : 'ai',
      blackName,
      winnerColor,
      winnerName,
      status: aiGame.status,
      reason: aiGame.resultReason,
      moveCount: aiGame.moves.length,
      finalFen: aiGame.fen,
      playedAt: nowIso,
      playedAtMs: nowTime,
    };

    setAiGame((prev) => (prev ? { ...prev, savedToHistory: true } : prev));
    if (myUid) {
      saveCompletedChessMatch(record);
    } else {
      setGuestLocalHistory((prev) => [record, ...prev]);
    }
  }, [aiGame?.status, aiGame?.savedToHistory, myUid, user.name]);

  const handleStartAiMatch = () => {
    setLobbyError(null);
    setActiveChessRoomId(null);
    setActiveRoom(null);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setConfirmResign(false);
    setRightTab('moves');

    const chosenColor: 'w' | 'b' =
      aiHumanColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : aiHumanColor;

    setBoardFlipped(chosenColor === 'b');
    setAiGame({
      difficulty: aiDifficulty,
      humanColor: chosenColor,
      fen: INITIAL_FEN,
      pgn: '',
      turn: 'w',
      status: 'active',
      winnerColor: '',
      resultReason: '',
      moves: [],
      timeControlSeconds: timeControlSec,
      whiteTimeMs: timeControlSec * 1000,
      blackTimeMs: timeControlSec * 1000,
      lastTickMs: Date.now(),
      savedToHistory: false,
    });
  };

  const handleCreateFriendRoom = async (friend?: ChatDirectoryUser) => {
    if (!myUid) return;
    setIsBusy(true);
    setLobbyError(null);
    try {
      let directRoom: ChatRoom | undefined;
      if (friend) {
        directRoom = await ensureDirectChatRoom(
          {
            uid: myUid,
            name: user.name,
            username: user.username,
            photoURL: user.avatar,
            grade: user.grade,
          },
          friend
        );
      }

      const room = await createChessRoom({
        host: { uid: myUid, name: user.name, avatar: user.avatar },
        invitedPeer: friend
          ? { uid: friend.uid, name: friend.name, avatar: friend.photoURL || '' }
          : undefined,
        timeControlSeconds: timeControlSec,
        hostPlaysWhite: friendColorPref === 'w',
        sourceChatId: directRoom?.id,
      });

      if (friend && directRoom) {
        await sendChatRoomMessage({
          room: directRoom,
          sender: { uid: myUid, name: user.name, avatar: user.avatar },
          text: `${user.name} invited you to Chess (${Math.round(timeControlSec / 60)}m). Room Code: ${room.roomCode}`,
          options: {
            messageType: 'chess_invite',
            chessRoomId: room.id,
            chessRoomCode: room.roomCode,
          },
        });
      }

      setActiveChessRoomId(room.id);
      setRightTab('moves');
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to create chess room.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myUid) return;
    const code = joinCodeInput.trim().toUpperCase();
    if (code.length < 4) {
      setLobbyError('Enter a valid 6-character room code.');
      return;
    }

    setIsBusy(true);
    setLobbyError(null);
    try {
      const room = await findChessRoomByCode(code);
      if (!room) {
        setLobbyError(`No chess room found with code "${code}".`);
        return;
      }
      await joinChessRoom(room, { uid: myUid, name: user.name, avatar: user.avatar });
      setJoinCodeInput('');
      setActiveChessRoomId(room.id);
    } catch (err: any) {
      setLobbyError(err?.message || 'Could not join chess room.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAcceptInviteRoom = async (room: ChessRoom) => {
    if (!myUid) return;
    setIsBusy(true);
    setLobbyError(null);
    try {
      await joinChessRoom(room, { uid: myUid, name: user.name, avatar: user.avatar });
      setActiveChessRoomId(room.id);
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to join invited match.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRejectInviteRoom = async (roomId: string) => {
    setLobbyError(null);
    try {
      await rejectChessInvite(roomId);
      setLobbyStatus('Chess invitation declined.');
      setTimeout(() => setLobbyStatus(null), 3000);
    } catch (err: any) {
      setLobbyError(err?.message || 'Could not decline invite.');
    }
  };

  const handleCancelChessInvite = async (roomId: string) => {
    setLobbyError(null);
    try {
      await cancelChessInvite(roomId);
      if (typeof window !== 'undefined' && window.localStorage.getItem('nexora_last_chess_room') === roomId) {
        window.localStorage.removeItem('nexora_last_chess_room');
      }
      if (activeChessRoomId === roomId) {
        setActiveChessRoomId(null);
        setActiveRoom(null);
      }
      setLobbyStatus('Chess invitation cancelled.');
      setTimeout(() => setLobbyStatus(null), 3000);
    } catch (err: any) {
      setLobbyError(err?.message || 'Could not cancel invite.');
    }
  };

  const inActiveMatch = Boolean(activeRoom || aiGame);
  const currentFen = activeRoom ? activeRoom.fen : aiGame ? aiGame.fen : INITIAL_FEN;
  const currentTurn: 'w' | 'b' = activeRoom
    ? activeRoom.turn
    : aiGame
    ? aiGame.turn
    : 'w';
  const currentStatus = activeRoom
    ? activeRoom.status
    : aiGame
    ? aiGame.status
    : 'waiting';
  const currentLastMove = activeRoom?.lastMove || aiGame?.lastMove;

  const myColor: 'w' | 'b' | null = activeRoom
    ? activeRoom.whiteUid === myUid
      ? 'w'
      : activeRoom.blackUid === myUid
      ? 'b'
      : null
    : aiGame
    ? aiGame.humanColor
    : null;

  const canPlayNow =
    currentStatus === 'active' &&
    myColor !== null &&
    currentTurn === myColor &&
    !aiThinking;

  const checkedKingSquare = useMemo(() => findCheckedKingSquare(currentFen), [currentFen]);
  const boardMatrix = useMemo(
    () => getBoardMatrix(currentFen, boardFlipped),
    [currentFen, boardFlipped]
  );
  const material = useMemo(() => extractCapturedMaterial(currentFen), [currentFen]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare || !canPlayNow) return [];
    return getLegalMovesForSquare(currentFen, selectedSquare);
  }, [currentFen, selectedSquare, canPlayNow]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<string, boolean>();
    legalMovesForSelected.forEach((m) => {
      map.set(m.to, Boolean(m.captured));
    });
    return map;
  }, [legalMovesForSelected]);

  const commitMove = async (from: Square, to: Square, promotion?: PromotionPiece) => {
    setSelectedSquare(null);
    setPendingPromotion(null);

    if (activeRoom && myUid) {
      const res = await submitMultiplayerChessMove(
        activeRoom,
        { uid: myUid, name: user.name, avatar: user.avatar },
        { from, to, promotion }
      );
      if (!res.ok) {
        setLobbyError(res.error || 'Move could not be played.');
      }
      return;
    }

    if (aiGame) {
      const res = executeChessMove(aiGame.fen, { from, to, promotion }, aiGame.pgn);
      if (!res.ok) return;
      const nowTime = Date.now();
      const dt = aiGame.moves.length > 0 ? Math.max(0, nowTime - aiGame.lastTickMs) : 0;
      const humanMovedColor = aiGame.turn;

      setAiGame((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          fen: res.fen,
          pgn: res.pgn,
          turn: res.turn,
          status: res.status,
          winnerColor: res.winnerColor,
          resultReason: res.reason,
          moves: [
            ...prev.moves,
            {
              moveNumber: prev.moves.length + 1,
              color: humanMovedColor,
              san: res.san,
              from: res.from,
              to: res.to,
            },
          ],
          lastMove: { from: res.from, to: res.to },
          whiteTimeMs:
            humanMovedColor === 'w' ? Math.max(0, prev.whiteTimeMs - dt) : prev.whiteTimeMs,
          blackTimeMs:
            humanMovedColor === 'b' ? Math.max(0, prev.blackTimeMs - dt) : prev.blackTimeMs,
          lastTickMs: nowTime,
        };
      });
    }
  };

  const handleSquareClick = (square: Square, piece: { type: string; color: 'w' | 'b' } | null) => {
    if (!canPlayNow) return;

    if (selectedSquare && legalTargetMap.has(square)) {
      if (isPromotionRequired(currentFen, selectedSquare, square)) {
        setPendingPromotion({ from: selectedSquare, to: square });
        return;
      }
      commitMove(selectedSquare, square);
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    if (piece && piece.color === myColor) {
      setSelectedSquare(square);
      return;
    }

    setSelectedSquare(null);
  };

  const handleResign = async () => {
    setConfirmResign(false);
    if (activeRoom && myUid) {
      await resignChessRoom(activeRoom, { uid: myUid, name: user.name, avatar: user.avatar });
      return;
    }
    if (aiGame && aiGame.status === 'active') {
      const botColor: 'w' | 'b' = aiGame.humanColor === 'w' ? 'b' : 'w';
      setAiGame((prev) =>
        prev
          ? {
              ...prev,
              status: 'resigned',
              winnerColor: botColor,
              resultReason: `${user.name} resigned. Computer (${prev.difficulty}) wins.`,
            }
          : prev
      );
    }
  };

  const handleSendInGameChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkedRoom || !activeRoom || !myUid || !chatDraft.trim() || sendingChat) return;

    setSendingChat(true);
    try {
      await sendChatRoomMessage({
        room: linkedRoom,
        sender: { uid: myUid, name: user.name, avatar: user.avatar },
        text: chatDraft.trim(),
      });
      setChatDraft('');
    } finally {
      setSendingChat(false);
    }
  };

  const liveWhiteMs = useMemo(() => {
    if (aiGame) return aiGame.whiteTimeMs;
    if (!activeRoom) return timeControlSec * 1000;
    if (activeRoom.status === 'active' && activeRoom.turn === 'w' && activeRoom.moveCount > 0) {
      return Math.max(0, activeRoom.whiteTimeMs - Math.max(0, nowMs - activeRoom.lastMoveAtMs));
    }
    return activeRoom.whiteTimeMs;
  }, [aiGame, activeRoom, nowMs, timeControlSec]);

  const liveBlackMs = useMemo(() => {
    if (aiGame) return aiGame.blackTimeMs;
    if (!activeRoom) return timeControlSec * 1000;
    if (activeRoom.status === 'active' && activeRoom.turn === 'b' && activeRoom.moveCount > 0) {
      return Math.max(0, activeRoom.blackTimeMs - Math.max(0, nowMs - activeRoom.lastMoveAtMs));
    }
    return activeRoom.blackTimeMs;
  }, [aiGame, activeRoom, nowMs, timeControlSec]);

  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'active' || activeRoom.moveCount === 0 || !myUid) {
      return;
    }
    if (activeRoom.turn === 'w' && liveWhiteMs <= 0) {
      claimChessTimeout(activeRoom, 'w', { uid: myUid, name: user.name, avatar: user.avatar });
    } else if (activeRoom.turn === 'b' && liveBlackMs <= 0) {
      claimChessTimeout(activeRoom, 'b', { uid: myUid, name: user.name, avatar: user.avatar });
    }
  }, [activeRoom, liveWhiteMs, liveBlackMs, myUid, user.name, user.avatar]);

  const pairedMoves = useMemo(() => {
    const raw = activeRoom
      ? roomMoves.map((m) => ({ san: m.san, color: m.color }))
      : aiGame
      ? aiGame.moves.map((m) => ({ san: m.san, color: m.color }))
      : [];

    const rows: Array<{ number: number; white?: string; black?: string }> = [];
    for (let i = 0; i < raw.length; i += 2) {
      rows.push({
        number: Math.floor(i / 2) + 1,
        white: raw[i]?.san,
        black: raw[i + 1]?.san,
      });
    }
    return rows;
  }, [activeRoom, roomMoves, aiGame]);

  const combinedHistory = myUid ? matchHistory : guestLocalHistory;

  if (!inActiveMatch) {
    return (
      <ChessLobby
        isAuthenticated={isAuthenticated}
        hasFirebaseUser={Boolean(firebaseUser)}
        signInWithGoogle={() => signInWithGoogle()}
        aiDifficulty={aiDifficulty}
        setAiDifficulty={setAiDifficulty}
        aiHumanColor={aiHumanColor}
        setAiHumanColor={setAiHumanColor}
        timeControlSec={timeControlSec}
        setTimeControlSec={setTimeControlSec}
        friendColorPref={friendColorPref}
        setFriendColorPref={setFriendColorPref}
        joinCodeInput={joinCodeInput}
        setJoinCodeInput={setJoinCodeInput}
        lobbyError={lobbyError}
        setLobbyError={setLobbyError}
        lobbyStatus={lobbyStatus}
        isBusy={isBusy}
        pendingChessInvites={pendingChessInvites}
        acceptedFriends={directoryUsers.length > 0 ? directoryUsers : acceptedFriends}
        myRooms={myRooms}
        combinedHistory={combinedHistory}
        myUid={myUid}
        onStartAiMatch={handleStartAiMatch}
        onCreateFriendRoom={handleCreateFriendRoom}
        onJoinByCode={handleJoinByCode}
        onAcceptInvite={handleAcceptInviteRoom}
        onRejectInvite={handleRejectInviteRoom}
        onCancelRoom={handleCancelChessInvite}
        onOpenRoom={setActiveChessRoomId}
      />
    );
  }

  const topColor: 'w' | 'b' = boardFlipped ? 'w' : 'b';
  const bottomColor: 'w' | 'b' = boardFlipped ? 'b' : 'w';

  const getPlayerMeta = (color: 'w' | 'b') => {
    if (activeRoom) {
      const uid = color === 'w' ? activeRoom.whiteUid : activeRoom.blackUid;
      const isHost = uid === activeRoom.hostUid;
      const name = uid
        ? isHost
          ? activeRoom.hostName
          : activeRoom.guestName || 'Challenger'
        : 'Waiting for opponent...';
      const avatar = uid ? (isHost ? activeRoom.hostAvatar : activeRoom.guestAvatar) : '';
      const dirUser = uid
        ? directoryUsers.find((f) => f.uid === uid) || acceptedFriends.find((f) => f.uid === uid)
        : undefined;
      const avatarKey =
        uid && uid === myUid
          ? user.equippedRewards?.avatarKey
          : dirUser?.avatarKey;
      const captured = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
      const adv = color === 'w' ? material.whiteAdvantage : -material.whiteAdvantage;
      const clockMs = color === 'w' ? liveWhiteMs : liveBlackMs;
      return {
        uid,
        name,
        avatar,
        avatarKey,
        captured,
        adv,
        clockMs,
        isAi: false,
        isSelf: Boolean(uid && uid === myUid),
        isOnline: dirUser?.online,
      };
    }

    const isHuman = aiGame?.humanColor === color;
    const name = isHuman ? user.name : `NEXORA Engine (${aiGame?.difficulty || 'Medium'})`;
    const avatar = isHuman ? user.avatar : '';
    const captured = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = color === 'w' ? material.whiteAdvantage : -material.whiteAdvantage;
    const clockMs = color === 'w' ? liveWhiteMs : liveBlackMs;
    return {
      uid: isHuman ? myUid : 'ai_engine',
      name,
      avatar,
      avatarKey: isHuman ? user.equippedRewards?.avatarKey : undefined,
      captured,
      adv,
      clockMs,
      isAi: !isHuman,
      isSelf: isHuman,
      isOnline: true,
    };
  };

  const topPlayer = getPlayerMeta(topColor);
  const bottomPlayer = getPlayerMeta(bottomColor);
  const opponentUid = activeRoom
    ? activeRoom.hostUid === myUid
      ? activeRoom.guestUid
      : activeRoom.hostUid
    : '';
  const opponentName = activeRoom
    ? activeRoom.hostUid === myUid
      ? activeRoom.guestName || 'Opponent'
      : activeRoom.hostName
    : '';
  const opponentDir = opponentUid ? directoryUsers.find((u) => u.uid === opponentUid) : undefined;
  const isOpponentOffline = Boolean(
    activeRoom?.status === 'active' && opponentDir && opponentDir.online === false
  );
  const isWaitingRoom = activeRoom?.status === 'waiting';
  const isTerminal = currentStatus !== 'active' && currentStatus !== 'waiting';
  const incomingDrawOffer = Boolean(activeRoom?.drawOfferBy) && activeRoom?.drawOfferBy !== myUid;

  return (
    <div className="space-y-4">
      {/* Top Match Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.localStorage.removeItem('nexora_last_chess_room');
              }
              setActiveChessRoomId(null);
              setActiveRoom(null);
              setAiGame(null);
              setSelectedSquare(null);
            }}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Back to Chess Lobby"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-500" />
              <h2 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100">
                {activeRoom
                  ? 'Online Multiplayer Chess'
                  : `Chess vs Computer (${aiGame?.difficulty})`}
              </h2>
              {activeRoom && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeRoom.roomCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold flex items-center gap-1 cursor-pointer"
                  title="Copy room code"
                >
                  <span>{activeRoom.roomCode}</span>
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isWaitingRoom
                ? `Waiting for challenger to join Room ${activeRoom?.roomCode}...`
                : isTerminal
                ? activeRoom?.resultReason || aiGame?.resultReason || 'Match finished'
                : aiThinking
                ? 'NEXORA Engine is calculating its move...'
                : `${currentTurn === 'w' ? 'White' : 'Black'} to move${
                    checkedKingSquare ? ' • CHECK!' : ''
                  }`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBoardFlipped((prev) => !prev)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Flip Board</span>
          </button>

          {isWaitingRoom && activeRoom && activeRoom.hostUid === myUid && (
            <button
              type="button"
              onClick={() => handleCancelChessInvite(activeRoom.id)}
              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancel Invite</span>
            </button>
          )}

          {activeRoom && opponentUid && opponentUid !== myUid && (
            <button
              type="button"
              onClick={() => setReportModalOpen((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
          )}

          {currentStatus === 'active' && (
            <>
              {activeRoom && !activeRoom.drawOfferBy && (
                <button
                  type="button"
                  onClick={() => offerChessDraw(activeRoom.id, myUid)}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  <span>Offer Draw</span>
                </button>
              )}

              {!confirmResign ? (
                <button
                  type="button"
                  onClick={() => setConfirmResign(true)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Resign</span>
                </button>
              ) : (
                <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-xl border border-rose-200 dark:border-rose-800">
                  <button
                    type="button"
                    onClick={handleResign}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Confirm Resign
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResign(false)}
                    className="px-2 py-1 rounded-lg text-slate-500 text-[11px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}

          {(isTerminal || aiGame) && (
            <button
              type="button"
              onClick={async () => {
                if (aiGame) {
                  handleStartAiMatch();
                } else if (activeRoom && myUid) {
                  if (activeRoom.rematchRoomId) {
                    setActiveChessRoomId(activeRoom.rematchRoomId);
                  } else {
                    const nextRoom = await createRematchChessRoom(activeRoom, {
                      uid: myUid,
                      name: user.name,
                      avatar: user.avatar,
                    });
                    setActiveChessRoomId(nextRoom.id);
                  }
                }
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer"
            >
              {activeRoom?.rematchRoomId ? 'Join Rematch' : activeRoom ? 'Rematch' : 'New Game'}
            </button>
          )}
        </div>
      </div>

      {isOpponentOffline && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{opponentName} appears offline · Waiting for reconnect (room state is preserved).</span>
        </div>
      )}

      {reportNotice && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{reportNotice}</span>
          <button type="button" onClick={() => setReportNotice(null)} className="cursor-pointer underline">Dismiss</button>
        </div>
      )}

      {reportModalOpen && activeRoom && opponentUid && (
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 shadow-sm space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Report Player ({opponentName})
            </span>
            <button type="button" onClick={() => setReportModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">Close</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="flex-1 min-w-[200px] p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold outline-none"
            >
              <option value="Stalling / Time-wasting">Stalling / Time-wasting</option>
              <option value="Abusive chat or unsportsmanlike conduct">Abusive chat or unsportsmanlike conduct</option>
              <option value="Suspicious play / cheating">Suspicious play / cheating</option>
              <option value="Intentional disconnect / griefing">Intentional disconnect / griefing</option>
            </select>
            <button
              type="button"
              disabled={reportSubmitting}
              onClick={async () => {
                if (!myUid) return;
                setReportSubmitting(true);
                try {
                  await submitGameBehaviorReport({
                    gameType: 'chess',
                    roomId: activeRoom.id,
                    roomCode: activeRoom.roomCode,
                    reporterUid: myUid,
                    reporterName: user.name,
                    reportedUid: opponentUid,
                    reportedName: opponentName,
                    reason: reportReason,
                  });
                  setReportModalOpen(false);
                  setReportNotice('Report submitted to NEXORA Fair-Play Moderation.');
                } finally {
                  setReportSubmitting(false);
                }
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {reportSubmitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </div>
      )}

      {incomingDrawOffer && activeRoom && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-amber-800 dark:text-amber-200">
            Opponent offered a Draw. Do you accept?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                respondToDrawOffer(
                  activeRoom,
                  { uid: myUid, name: user.name, avatar: user.avatar },
                  true
                )
              }
              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
            >
              Accept Draw
            </button>
            <button
              type="button"
              onClick={() =>
                respondToDrawOffer(
                  activeRoom,
                  { uid: myUid, name: user.name, avatar: user.avatar },
                  false
                )
              }
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 font-bold cursor-pointer"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {isTerminal && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-300 shrink-0" />
            <div>
              <p className="font-extrabold text-sm">
                {activeRoom?.resultReason || aiGame?.resultReason}
              </p>
              <p className="text-[11px] text-indigo-100">
                Match recorded • {pairedMoves.length} moves played
              </p>
            </div>
          </div>
          {activeRoom && (
            <button
              type="button"
              onClick={async () => {
                if (activeRoom.rematchRoomId) {
                  setActiveChessRoomId(activeRoom.rematchRoomId);
                } else if (myUid) {
                  const nextRoom = await createRematchChessRoom(activeRoom, {
                    uid: myUid,
                    name: user.name,
                    avatar: user.avatar,
                  });
                  setActiveChessRoomId(nextRoom.id);
                }
              }}
              className="px-4 py-2 rounded-xl bg-white text-indigo-700 text-xs font-extrabold cursor-pointer"
            >
              {activeRoom.rematchRoomId ? 'Join Rematch →' : 'Play Rematch'}
            </button>
          )}
        </div>
      )}

      {/* Main 2-Column Match Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-6 items-start">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3 relative">
          {/* Top Opponent Strip */}
          <div className="flex items-center justify-between gap-3 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {topPlayer.isAi ? (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
              ) : (
                <DynamicUserAvatar
                  src={topPlayer.avatar}
                  alt={topPlayer.name}
                  avatarKey={topPlayer.avatarKey}
                  equipped={topPlayer.isSelf ? user.equippedRewards : undefined}
                  size="sm"
                  isOnline={topPlayer.isOnline}
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {topPlayer.name}
                  </p>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {topColor === 'w' ? 'White' : 'Black'}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 min-h-[16px]">
                  {topPlayer.captured.slice(0, 8).map((p, idx) => (
                    <div key={idx} className="w-4 h-4">
                      <ChessPieceSvg type={p} color={topColor === 'w' ? 'b' : 'w'} className="w-4 h-4" />
                    </div>
                  ))}
                  {topPlayer.adv > 0 && (
                    <span className="ml-1 text-[10px] font-extrabold text-emerald-600">
                      +{topPlayer.adv}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div
              className={`px-3 py-1.5 rounded-xl font-mono text-sm font-black flex items-center gap-1.5 border ${
                currentStatus === 'active' && currentTurn === topColor
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatClockMs(topPlayer.clockMs)}</span>
            </div>
          </div>

          {/* 8x8 Interactive Chessboard */}
          <div className="relative w-full max-w-[540px] mx-auto aspect-square rounded-2xl overflow-hidden border-4 border-slate-800 dark:border-slate-700 shadow-lg select-none">
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {boardMatrix.map((row, rIdx) =>
                row.map((cell, cIdx) => {
                  const isLightSquare = (rIdx + cIdx) % 2 === 0;
                  const isSelected = selectedSquare === cell.square;
                  const isLastMove =
                    currentLastMove?.from === cell.square ||
                    currentLastMove?.to === cell.square;
                  const isKingChecked = checkedKingSquare === cell.square;
                  const isLegalTarget = legalTargetMap.has(cell.square);
                  const isCaptureTarget = legalTargetMap.get(cell.square) === true;

                  const rankLabel = cIdx === 0 ? cell.square[1] : null;
                  const fileLabel = rIdx === 7 ? cell.square[0] : null;

                  return (
                    <button
                      key={cell.square}
                      type="button"
                      data-square={cell.square}
                      onClick={() => handleSquareClick(cell.square, cell.piece)}
                      className={`relative flex items-center justify-center w-full h-full transition-colors focus:outline-none ${
                        isSelected
                          ? 'bg-amber-300'
                          : isKingChecked
                          ? 'bg-rose-500/85'
                          : isLastMove
                          ? isLightSquare
                            ? 'bg-amber-200/80'
                            : 'bg-amber-500/60'
                          : isLightSquare
                          ? 'bg-[#F1EDE1]'
                          : 'bg-[#5B7396]'
                      }`}
                    >
                      {rankLabel && (
                        <span
                          className={`absolute top-0.5 left-1 text-[9px] font-bold leading-none pointer-events-none ${
                            isLightSquare ? 'text-[#5B7396]' : 'text-[#F1EDE1]'
                          }`}
                        >
                          {rankLabel}
                        </span>
                      )}
                      {fileLabel && (
                        <span
                          className={`absolute bottom-0.5 right-1 text-[9px] font-bold leading-none pointer-events-none ${
                            isLightSquare ? 'text-[#5B7396]' : 'text-[#F1EDE1]'
                          }`}
                        >
                          {fileLabel}
                        </span>
                      )}

                      {cell.piece && (
                        <ChessPieceSvg
                          type={cell.piece.type}
                          color={cell.piece.color}
                          className="w-[82%] h-[82%] pointer-events-none z-10"
                        />
                      )}

                      {isLegalTarget && !isCaptureTarget && (
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-600/55 pointer-events-none z-20" />
                      )}

                      {isLegalTarget && isCaptureTarget && (
                        <span className="absolute inset-1 rounded-full border-[3px] border-rose-500/80 pointer-events-none z-20" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {pendingPromotion && myColor && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Pawn Promotion"
                data-testid="chess-promotion-modal"
                onClick={() => setPendingPromotion(null)}
                className="absolute inset-0 z-30 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-3 text-center max-w-xs w-full animate-in fade-in zoom-in-95 duration-150"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                      Promote Pawn To
                    </p>
                    <button
                      type="button"
                      onClick={() => setPendingPromotion(null)}
                      aria-label="Cancel pawn promotion"
                      className="text-[11px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-2 py-0.5 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { sym: 'q' as PromotionPiece, label: 'Queen' },
                        { sym: 'r' as PromotionPiece, label: 'Rook' },
                        { sym: 'b' as PromotionPiece, label: 'Bishop' },
                        { sym: 'n' as PromotionPiece, label: 'Knight' },
                      ] as const
                    ).map(({ sym, label }) => (
                      <button
                        key={sym}
                        type="button"
                        data-testid={`promote-to-${sym}`}
                        aria-label={`Promote to ${label}`}
                        onClick={() =>
                          commitMove(pendingPromotion.from, pendingPromotion.to, sym)
                        }
                        className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 hover:scale-105 transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <ChessPieceSvg type={sym} color={myColor} className="w-9 h-9" />
                        <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200">
                          {label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Player Strip */}
          <div className="flex items-center justify-between gap-3 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {bottomPlayer.isAi ? (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
              ) : (
                <DynamicUserAvatar
                  src={bottomPlayer.avatar}
                  alt={bottomPlayer.name}
                  avatarKey={bottomPlayer.avatarKey}
                  equipped={bottomPlayer.isSelf ? user.equippedRewards : undefined}
                  size="sm"
                  isOnline={bottomPlayer.isOnline}
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {bottomPlayer.name}
                  </p>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {bottomColor === 'w' ? 'White' : 'Black'}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 min-h-[16px]">
                  {bottomPlayer.captured.slice(0, 8).map((p, idx) => (
                    <div key={idx} className="w-4 h-4">
                      <ChessPieceSvg
                        type={p}
                        color={bottomColor === 'w' ? 'b' : 'w'}
                        className="w-4 h-4"
                      />
                    </div>
                  ))}
                  {bottomPlayer.adv > 0 && (
                    <span className="ml-1 text-[10px] font-extrabold text-emerald-600">
                      +{bottomPlayer.adv}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div
              className={`px-3 py-1.5 rounded-xl font-mono text-sm font-black flex items-center gap-1.5 border ${
                currentStatus === 'active' && currentTurn === bottomColor
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatClockMs(bottomPlayer.clockMs)}</span>
            </div>
          </div>
        </div>

        {/* Right Panel: Moves History + Embedded Live Multiplayer Chat */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col h-[520px] overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-1 bg-slate-50 dark:bg-slate-950/40 shrink-0">
            <button
              type="button"
              onClick={() => setRightTab('moves')}
              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                rightTab === 'moves'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Moves ({pairedMoves.length})
            </button>
            <button
              type="button"
              disabled={!activeRoom || !linkedRoom}
              onClick={() => setRightTab('chat')}
              className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                rightTab === 'chat'
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Friend Chat</span>
            </button>
          </div>

          {rightTab === 'moves' ? (
            <div ref={movesListRef} className="flex-1 overflow-y-auto p-3 space-y-1 text-xs">
              {pairedMoves.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
                  <Crown className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                  <p className="font-semibold text-slate-600 dark:text-slate-300">
                    {isWaitingRoom ? 'Waiting for opponent to join' : 'Make the opening move!'}
                  </p>
                  <p className="text-[11px]">
                    Select any piece to preview legal moves, captures, castling, or en passant.
                  </p>
                </div>
              ) : (
                pairedMoves.map((row) => (
                  <div
                    key={row.number}
                    className="grid grid-cols-[36px_1fr_1fr] items-center px-2.5 py-1.5 rounded-xl odd:bg-slate-50 dark:odd:bg-slate-800/40 font-mono"
                  >
                    <span className="text-slate-400 font-bold">{row.number}.</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {row.white || ''}
                    </span>
                    <span className="font-bold text-slate-600 dark:text-slate-300">
                      {row.black || ''}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div ref={chatThreadRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {inGameChatMsgs.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-8">
                    Send a live message to your opponent while you play!
                  </p>
                ) : (
                  inGameChatMsgs.map((m) => {
                    const mine = m.senderId === myUid;
                    return (
                      <div
                        key={m.id}
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                          mine
                            ? 'ml-auto bg-indigo-600 text-white'
                            : 'mr-auto bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <p className="break-words">{m.deleted ? 'Message deleted' : m.text}</p>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                onSubmit={handleSendInGameChat}
                className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Message opponent..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || sendingChat}
                  className="p-2 rounded-xl bg-indigo-600 text-white disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
