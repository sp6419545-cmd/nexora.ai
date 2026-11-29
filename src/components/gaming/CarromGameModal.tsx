import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Target,
  X,
  Trophy,
  Cpu,
  Users,
  Copy,
  Check,
  Search,
  RefreshCw,
  LogIn,
  Crosshair,
  Sparkles,
  RotateCcw,
  ShieldAlert,
  WifiOff,
  XCircle,
  UserPlus,
  Volume2,
  VolumeX,
  Globe,
  Timer,
  Coins,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChatDirectoryUser } from '../../types';
import {
  CARROM_BASELINE_MAX,
  CARROM_BASELINE_MIN,
  CARROM_BASELINE_X_LEFT,
  CARROM_BASELINE_X_RIGHT,
  CARROM_BASELINE_Y_BOTTOM,
  CARROM_BASELINE_Y_TOP,
  CARROM_BOARD_SIZE,
  CARROM_COIN_RADIUS,
  CARROM_POCKETS,
  CARROM_POCKET_RADIUS,
  CARROM_WALL_MARGIN,
  CarromCoin,
  CarromGameState,
  CarromPlayer,
  CarromSide,
  CarromStrikerState,
  clampBaselinePos,
  computeBotCarromShot,
  createInitialCarromCoins,
  createStrikerForSide,
  evaluateCarromShotResult,
  getBaselineCoordsForSide,
  getSideForPlayer,
  getSideSequenceStartingAt,
  stepCarromPhysics,
} from '../../utils/carromEngine';
import {
  CarromMatchRecord,
  CarromRoom,
  cancelCarromRoom,
  createCarromRoom,
  createRematchCarromRoom,
  findCarromRoomByCode,
  findOrCreatePublicCarromRoom,
  invitePeerToCarromRoom,
  joinCarromRoom,
  respondToCarromInvite,
  saveCompletedCarromMatch,
  startCarromRoomNow,
  submitCarromShotResult,
  subscribeCarromHistory,
  subscribeCarromRoom,
  subscribeIncomingCarromInvites,
  subscribeMyActiveCarromRooms,
  subscribePublicWaitingCarromRooms,
} from '../../services/carromService';
import { submitGameBehaviorReport } from '../../services/gameReportService';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';
import {
  isGameAudioMuted,
  playCarromPocketSound,
  playCarromStrikeSound,
  playHomeWinSound,
  setGameAudioMuted,
} from '../../utils/gameAudio';

interface CarromGameModalProps {
  onClose: () => void;
  initialRoomId?: string | null;
}

const MATCH_TIME_LIMIT_SEC = 300; // 5:00 timed match

export const CarromGameModal: React.FC<CarromGameModalProps> = ({
  onClose,
  initialRoomId,
}) => {
  const { user, isAuthenticated, acceptedFriends, directoryUsers, claimGamingReward } = useApp();
  const uid = user.uid || user.id || 'guest_player';
  const userAvatarKey = user.equippedRewards?.avatarKey;

  const [viewMode, setViewMode] = useState<'lobby' | 'game'>('lobby');
  const [gameMode, setGameMode] = useState<'computer' | 'local' | 'practice' | 'online'>('computer');
  const [boardType, setBoardType] = useState<'2p' | '3p'>('2p');
  const [preferredSide, setPreferredSide] = useState<CarromSide>('south');
  const [activeRoom, setActiveRoom] = useState<CarromRoom | null>(null);
  const [localGameState, setLocalGameState] = useState<CarromGameState | null>(null);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isGameAudioMuted());

  const [incomingInvites, setIncomingInvites] = useState<CarromRoom[]>([]);
  const [myRooms, setMyRooms] = useState<CarromRoom[]>([]);
  const [publicRooms, setPublicRooms] = useState<CarromRoom[]>([]);
  const [matchHistory, setMatchHistory] = useState<CarromMatchRecord[]>([]);

  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyStatus, setLobbyStatus] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [matchmakingBusy, setMatchmakingBusy] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTargetUid, setReportTargetUid] = useState('');
  const [reportReason, setReportReason] = useState('Stalling / Time-wasting');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const restoredOnceRef = useRef(false);

  // Timer & Rewards tracking
  const [matchTimeLeftSec, setMatchTimeLeftSec] = useState<number>(MATCH_TIME_LIMIT_SEC);
  const matchStartedAtRef = useRef<number>(Date.now());
  const rewardClaimedKeyRef = useRef<string | null>(null);
  const [earnedBanner, setEarnedBanner] = useState<{ xp: number; coins: number } | null>(null);

  // Interactive Striker & Physics state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strikerSliderPos, setStrikerSliderPos] = useState<number>(CARROM_BOARD_SIZE / 2);
  const [aimAngleDeg, setAimAngleDeg] = useState<number>(-90);
  const [shotPowerPct, setShotPowerPct] = useState<number>(78);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [dragAimVector, setDragAimVector] = useState<{
    dx: number;
    dy: number;
    powerPct: number;
  } | null>(null);

  const isSimulatingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const historySavedKeyRef = useRef<string | null>(null);

  const activeState: CarromGameState | null =
    gameMode === 'online' ? activeRoom?.gameState || null : localGameState;

  const simSnapshotRef = useRef<{
    coins: CarromCoin[];
    striker: CarromStrikerState | null;
  }>({
    coins: [],
    striker: null,
  });

  // Subscribe online rooms, public waiting tables & invites
  useEffect(() => {
    if (!isAuthenticated || !user.uid) return;
    const unsubInvites = subscribeIncomingCarromInvites(user.uid, setIncomingInvites);
    const unsubRooms = subscribeMyActiveCarromRooms(user.uid, setMyRooms);
    const unsubPublic = subscribePublicWaitingCarromRooms(setPublicRooms);
    const unsubHistory = subscribeCarromHistory(user.uid, setMatchHistory);
    return () => {
      unsubInvites();
      unsubRooms();
      unsubPublic();
      unsubHistory();
    };
  }, [isAuthenticated, user.uid]);

  useEffect(() => {
    if (!activeRoom?.id || gameMode !== 'online') return;
    const unsub = subscribeCarromRoom(activeRoom.id, (updatedRoom) => {
      setActiveRoom(updatedRoom);
    });
    return () => unsub();
  }, [activeRoom?.id, gameMode]);

  useEffect(() => {
    if (!initialRoomId) return;
    const unsub = subscribeCarromRoom(initialRoomId, (room) => {
      setActiveRoom(room);
      setGameMode('online');
      setViewMode('game');
    });
    return () => unsub();
  }, [initialRoomId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated || !user.uid) return;
    if (activeRoom && (activeRoom.status === 'active' || activeRoom.status === 'waiting')) {
      window.localStorage.setItem('nexora_last_carrom_room', activeRoom.id);
    } else if (activeRoom && activeRoom.status === 'completed') {
      if (window.localStorage.getItem('nexora_last_carrom_room') === activeRoom.id) {
        window.localStorage.removeItem('nexora_last_carrom_room');
      }
    }
  }, [activeRoom?.id, activeRoom?.status, isAuthenticated, user.uid]);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      restoredOnceRef.current ||
      initialRoomId ||
      activeRoom ||
      !isAuthenticated ||
      !user.uid
    ) {
      return;
    }
    const savedId = window.localStorage.getItem('nexora_last_carrom_room');
    const found = savedId ? myRooms.find((r) => r.id === savedId && r.status === 'active') : undefined;
    if (found) {
      restoredOnceRef.current = true;
      setActiveRoom(found);
      setGameMode('online');
      setViewMode('game');
    }
  }, [initialRoomId, activeRoom, isAuthenticated, user.uid, myRooms]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const currentPlayer: CarromPlayer | null = useMemo(() => {
    if (!activeState) return null;
    return activeState.players[activeState.activePlayerIndex] || activeState.players[0] || null;
  }, [activeState]);

  const currentSide: CarromSide = useMemo(() => {
    if (!currentPlayer || !activeState) return 'south';
    return getSideForPlayer(currentPlayer, activeState.players.length);
  }, [activeState, currentPlayer]);

  const currentBaselineMeta = useMemo(() => {
    return getBaselineCoordsForSide(currentSide, strikerSliderPos);
  }, [currentSide, strikerSliderPos]);

  const myPlayer: CarromPlayer | null = useMemo(() => {
    if (!activeState) return null;
    return activeState.players.find((p) => p.uid === uid) || null;
  }, [activeState, uid]);

  const canHumanShoot = useMemo(() => {
    if (!activeState || activeState.status !== 'active' || isSimulating || !currentPlayer) {
      return false;
    }
    if (currentPlayer.isComputer) return false;
    if (gameMode === 'local' || gameMode === 'practice') return true;
    return currentPlayer.uid === uid;
  }, [activeState, currentPlayer, gameMode, isSimulating, uid]);

  // Adjust default inward aim direction whenever active turn side changes
  useEffect(() => {
    if (!currentPlayer || isSimulating) return;
    setStrikerSliderPos(CARROM_BOARD_SIZE / 2);
    const meta = getBaselineCoordsForSide(currentSide, CARROM_BOARD_SIZE / 2);
    setAimAngleDeg(meta.defaultAngleDeg);
  }, [currentPlayer?.uid, currentPlayer?.seat, currentSide, activeState?.shotCount, isSimulating]);

  // Match Countdown Timer for active matches
  useEffect(() => {
    if (viewMode !== 'game' || !activeState || activeState.status !== 'active') return;
    const id = window.setInterval(() => {
      setMatchTimeLeftSec((prev) => {
        if (prev <= 1) {
          // Time up — finalize local match winner by score if local/bot/practice
          if (gameMode !== 'online') {
            setLocalGameState((curr) => {
              if (!curr || curr.status !== 'active') return curr;
              let winnerTeam: 'w' | 'b' = curr.scoreW >= curr.scoreB ? 'w' : 'b';
              let winnerUid: string | undefined;
              if (curr.mode === '3p' && curr.playerScores) {
                const top = [...curr.players].sort(
                  (a, b) => (curr.playerScores?.[b.uid] || 0) - (curr.playerScores?.[a.uid] || 0)
                )[0];
                if (top) {
                  winnerUid = top.uid;
                  winnerTeam = top.team;
                }
              }
              return {
                ...curr,
                status: 'won',
                winnerTeam,
                winnerUid,
                lastAction: 'Time Up! Winner decided by points.',
              };
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [viewMode, activeState?.status, gameMode]);

  // Persist completed match history & claim server-verified Coins + XP reward once
  useEffect(() => {
    if (!activeState || activeState.status !== 'won') return;
    const key =
      gameMode === 'online'
        ? `online_${activeRoom?.id}_${activeState.shotCount}`
        : `${gameMode}_${activeState.mode}_${activeState.shotCount}`;
    if (historySavedKeyRef.current === key) return;
    historySavedKeyRef.current = key;

    const winnerTeam = activeState.winnerTeam || 'w';
    const playerInMatch = activeState.players.find((p) => p.uid === uid);
    const userWon =
      activeState.mode === '3p'
        ? activeState.winnerUid === uid
        : playerInMatch?.team === winnerTeam;

    if (isAuthenticated && user.uid && activeState.players.some((p) => p.uid === user.uid)) {
      saveCompletedCarromMatch({
        mode: gameMode === 'online' ? 'multiplayer' : 'computer',
        boardMode: activeState.mode === '3p' ? '3p' : '2p',
        players: activeState.players.filter((p) => !p.isComputer).map((p) => p.uid),
        playerNames: activeState.players.map((p) => p.name),
        winnerTeam,
        scoreW: activeState.scoreW,
        scoreB: activeState.scoreB,
        reason: activeState.lastAction,
        playedAtMs: Date.now(),
      }).catch(() => {});
    }

    if (rewardClaimedKeyRef.current !== key) {
      rewardClaimedKeyRef.current = key;
      const durationSec = Math.max(10, Math.round((Date.now() - matchStartedAtRef.current) / 1000));
      const rewardMode =
        gameMode === 'practice'
          ? 'practice'
          : gameMode === 'computer'
          ? 'bot'
          : gameMode === 'online'
          ? activeState.mode === '3p'
            ? 'online_3p'
            : 'online_2p'
          : activeState.mode === '3p'
          ? 'local_3p'
          : 'local_2p';

      const myScore =
        activeState.mode === '3p'
          ? activeState.playerScores?.[uid] ?? 0
          : playerInMatch?.team === 'b'
          ? activeState.scoreB
          : activeState.scoreW;

      const queenCovered =
        activeState.queenCoveredByUid === uid ||
        (playerInMatch?.team === 'w' && activeState.queenState === 'covered_w') ||
        (playerInMatch?.team === 'b' && activeState.queenState === 'covered_b');

      claimGamingReward(
        {
          game: 'carrom',
          mode: rewardMode,
          won: Boolean(userWon),
          playerScore: myScore,
          queenCovered,
          durationSec,
        },
        `carrom_${Date.now()}`,
        queenCovered
          ? 'carrom_queen_master'
          : userWon && activeState.mode !== 'practice'
          ? 'carrom_online_winner'
          : undefined
      )
        .then((res) => {
          if (res.xpEarned > 0 || res.coinsEarned > 0) {
            setEarnedBanner({ xp: res.xpEarned, coins: res.coinsEarned });
          }
        })
        .catch(() => {});
    }
  }, [activeRoom?.id, activeState, claimGamingReward, gameMode, isAuthenticated, uid, user.uid]);

  const selectablePeers: ChatDirectoryUser[] = useMemo(() => {
    const map = new Map<string, ChatDirectoryUser>();
    [...acceptedFriends, ...directoryUsers].forEach((u) => {
      if (u.uid && u.uid !== uid) map.set(u.uid, u);
    });
    const list = Array.from(map.values());
    const q = friendSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q)
    );
  }, [acceptedFriends, directoryUsers, friendSearch, uid]);

  // Draw 4-sided Carrom Board onto <canvas>
  const renderBoardCanvas = useCallback(
    (
      coinsToDraw: CarromCoin[],
      strikerToDraw: CarromStrikerState | null,
      options: {
        activeSide?: CarromSide;
        showAimGuide?: boolean;
        angleDeg?: number;
        powerPct?: number;
        customVec?: { dx: number; dy: number; powerPct: number } | null;
      }
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const S = CARROM_BOARD_SIZE;
      const M = CARROM_WALL_MARGIN;
      const cx = S / 2;
      const cy = S / 2;
      const activeSide = options.activeSide || 'south';

      ctx.clearRect(0, 0, S, S);

      // Outer hardwood frame with warm polished highlight
      const frameGrad = ctx.createLinearGradient(0, 0, S, S);
      frameGrad.addColorStop(0, '#5a2407');
      frameGrad.addColorStop(0.48, '#853c12');
      frameGrad.addColorStop(1, '#3b1504');
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, S, S);

      // Corner brass studs
      [
        [20, 20],
        [S - 20, 20],
        [20, S - 20],
        [S - 20, S - 20],
      ].forEach(([sx, sy]) => {
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // Inner wooden border bevel
      ctx.strokeStyle = '#a14b16';
      ctx.lineWidth = 5;
      ctx.strokeRect(M - 2, M - 2, S - (M - 2) * 2, S - (M - 2) * 2);

      // Maple playing surface
      const surfaceGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, S * 0.65);
      surfaceGrad.addColorStop(0, '#fef9e7');
      surfaceGrad.addColorStop(0.7, '#fde68a');
      surfaceGrad.addColorStop(1, '#f3ca7e');
      ctx.fillStyle = surfaceGrad;
      ctx.fillRect(M, M, S - M * 2, S - M * 2);

      // Center decorative 8-point lotus star & outer/inner rings
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 78, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 86, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(190, 18, 60, 0.16)' : 'rgba(120, 53, 15, 0.14)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a - 0.18) * 42, cy + Math.sin(a - 0.18) * 42);
        ctx.lineTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
        ctx.lineTo(cx + Math.cos(a + 0.18) * 42, cy + Math.sin(a + 0.18) * 42);
        ctx.closePath();
        ctx.fill();
      }

      // Inner queen circle
      ctx.fillStyle = 'rgba(225, 29, 72, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, CARROM_COIN_RADIUS + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 4 Diagonal foul/guide arrows toward corner pockets
      const diagOffsets = [
        { sx: cx - 95, sy: cy - 95, ex: 112, ey: 112 },
        { sx: cx + 95, sy: cy - 95, ex: S - 112, ey: 112 },
        { sx: cx - 95, sy: cy + 95, ex: 112, ey: S - 112 },
        { sx: cx + 95, sy: cy + 95, ex: S - 112, ey: S - 112 },
      ];
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
      ctx.lineWidth = 1.8;
      diagOffsets.forEach((d) => {
        ctx.beginPath();
        ctx.moveTo(d.sx, d.sy);
        ctx.lineTo(d.ex, d.ey);
        ctx.stroke();
      });

      // ALL 4 Baselines: South (bottom), North (top), West (left), East (right)
      const drawHorizontalBaseline = (by: number, highlighted: boolean) => {
        if (highlighted) {
          ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
          ctx.fillRect(CARROM_BASELINE_MIN - 14, by - 16, CARROM_BASELINE_MAX - CARROM_BASELINE_MIN + 28, 32);
        }
        ctx.strokeStyle = highlighted ? '#0284c7' : '#78350f';
        ctx.lineWidth = highlighted ? 2.6 : 2;
        ctx.beginPath();
        ctx.moveTo(CARROM_BASELINE_MIN, by - 14);
        ctx.lineTo(CARROM_BASELINE_MAX, by - 14);
        ctx.moveTo(CARROM_BASELINE_MIN, by + 14);
        ctx.lineTo(CARROM_BASELINE_MAX, by + 14);
        ctx.stroke();

        [CARROM_BASELINE_MIN, CARROM_BASELINE_MAX].forEach((bx) => {
          ctx.fillStyle = highlighted ? '#0ea5e9' : '#dc2626';
          ctx.beginPath();
          ctx.arc(bx, by, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
      };

      const drawVerticalBaseline = (bx: number, highlighted: boolean) => {
        if (highlighted) {
          ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
          ctx.fillRect(bx - 16, CARROM_BASELINE_MIN - 14, 32, CARROM_BASELINE_MAX - CARROM_BASELINE_MIN + 28);
        }
        ctx.strokeStyle = highlighted ? '#0284c7' : '#78350f';
        ctx.lineWidth = highlighted ? 2.6 : 2;
        ctx.beginPath();
        ctx.moveTo(bx - 14, CARROM_BASELINE_MIN);
        ctx.lineTo(bx - 14, CARROM_BASELINE_MAX);
        ctx.moveTo(bx + 14, CARROM_BASELINE_MIN);
        ctx.lineTo(bx + 14, CARROM_BASELINE_MAX);
        ctx.stroke();

        [CARROM_BASELINE_MIN, CARROM_BASELINE_MAX].forEach((by) => {
          ctx.fillStyle = highlighted ? '#0ea5e9' : '#dc2626';
          ctx.beginPath();
          ctx.arc(bx, by, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
      };

      drawHorizontalBaseline(CARROM_BASELINE_Y_BOTTOM, activeSide === 'south');
      drawHorizontalBaseline(CARROM_BASELINE_Y_TOP, activeSide === 'north');
      drawVerticalBaseline(CARROM_BASELINE_X_LEFT, activeSide === 'west');
      drawVerticalBaseline(CARROM_BASELINE_X_RIGHT, activeSide === 'east');

      // Subtle compass edge tags on hardwood border
      ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NORTH', cx, 24);
      ctx.fillText('SOUTH', cx, S - 16);
      ctx.save();
      ctx.translate(22, cy);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('WEST', 0, 0);
      ctx.restore();
      ctx.save();
      ctx.translate(S - 22, cy);
      ctx.rotate(Math.PI / 2);
      ctx.fillText('EAST', 0, 0);
      ctx.restore();

      // 4 Corner Pockets
      CARROM_POCKETS.forEach((p) => {
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(p.x, p.y, CARROM_POCKET_RADIUS, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, CARROM_POCKET_RADIUS - 6, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Render Coins
      coinsToDraw.forEach((c) => {
        if (c.pocketed) return;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.beginPath();
        ctx.arc(c.x + 2, c.y + 3, c.radius, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createRadialGradient(
          c.x - 4,
          c.y - 4,
          2,
          c.x,
          c.y,
          c.radius
        );
        if (c.type === 'w') {
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.75, '#f1f5f9');
          grad.addColorStop(1, '#cbd5e1');
        } else if (c.type === 'b') {
          grad.addColorStop(0, '#475569');
          grad.addColorStop(0.7, '#1e293b');
          grad.addColorStop(1, '#020617');
        } else {
          grad.addColorStop(0, '#fb7185');
          grad.addColorStop(0.7, '#e11d48');
          grad.addColorStop(1, '#881337');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle =
          c.type === 'w' ? '#94a3b8' : c.type === 'b' ? '#64748b' : '#fecdd3';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radius * 0.58, 0, Math.PI * 2);
        ctx.strokeStyle =
          c.type === 'q'
            ? 'rgba(254, 240, 138, 0.7)'
            : c.type === 'w'
            ? 'rgba(148, 163, 184, 0.45)'
            : 'rgba(148, 163, 184, 0.35)';
        ctx.stroke();
      });

      // Render Striker
      if (strikerToDraw && !strikerToDraw.pocketed) {
        if (options.showAimGuide) {
          let ux = 0;
          let uy = -1;
          let pwr = options.powerPct ?? 75;
          if (options.customVec) {
            const len = Math.max(1, Math.hypot(options.customVec.dx, options.customVec.dy));
            ux = options.customVec.dx / len;
            uy = options.customVec.dy / len;
            pwr = options.customVec.powerPct;
          } else {
            const rad = ((options.angleDeg ?? -90) * Math.PI) / 180;
            ux = Math.cos(rad);
            uy = Math.sin(rad);
          }

          const guideLen = 70 + pwr * 1.45;
          ctx.save();
          ctx.setLineDash([7, 6]);
          ctx.strokeStyle = pwr > 85 ? '#f43f5e' : '#0284c7';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(strikerToDraw.x, strikerToDraw.y);
          ctx.lineTo(strikerToDraw.x + ux * guideLen, strikerToDraw.y + uy * guideLen);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = pwr > 85 ? '#f43f5e' : '#0284c7';
          ctx.beginPath();
          ctx.arc(
            strikerToDraw.x + ux * guideLen,
            strikerToDraw.y + uy * guideLen,
            4.5,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.beginPath();
        ctx.arc(strikerToDraw.x + 2, strikerToDraw.y + 3, strikerToDraw.radius, 0, Math.PI * 2);
        ctx.fill();

        const stGrad = ctx.createRadialGradient(
          strikerToDraw.x - 5,
          strikerToDraw.y - 5,
          2,
          strikerToDraw.x,
          strikerToDraw.y,
          strikerToDraw.radius
        );
        stGrad.addColorStop(0, '#e0f2fe');
        stGrad.addColorStop(0.55, '#38bdf8');
        stGrad.addColorStop(1, '#0369a1');
        ctx.fillStyle = stGrad;
        ctx.beginPath();
        ctx.arc(strikerToDraw.x, strikerToDraw.y, strikerToDraw.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(strikerToDraw.x, strikerToDraw.y, strikerToDraw.radius * 0.45, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    },
    []
  );

  // Re-draw static board when gameState or striker controls update
  useEffect(() => {
    if (viewMode !== 'game' || !activeState || isSimulating) return;
    const idleStriker = createStrikerForSide(currentSide, strikerSliderPos);
    simSnapshotRef.current = { coins: activeState.coins, striker: idleStriker };
    renderBoardCanvas(activeState.coins, idleStriker, {
      activeSide: currentSide,
      showAimGuide: canHumanShoot && activeState.status === 'active',
      angleDeg: aimAngleDeg,
      powerPct: shotPowerPct,
      customVec: dragAimVector,
    });
  }, [
    viewMode,
    activeState,
    currentSide,
    strikerSliderPos,
    aimAngleDeg,
    shotPowerPct,
    dragAimVector,
    isSimulating,
    canHumanShoot,
    renderBoardCanvas,
  ]);

  // Execute live animated shot and commit resulting board state
  const executePhysicsShot = useCallback(
    (shotState: CarromGameState, startPos: number, side: CarromSide, vx: number, vy: number) => {
      if (isSimulatingRef.current) return;
      let simCoins = shotState.coins.map((c) => ({ ...c, vx: 0, vy: 0 }));
      let simStriker = createStrikerForSide(side, startPos);
      simStriker.vx = vx;
      simStriker.vy = vy;

      isSimulatingRef.current = true;
      setIsSimulating(true);
      setDragAimVector(null);
      const impactMag = Math.min(1, Math.hypot(vx, vy) / 1400);
      playCarromStrikeSound(impactMag);

      const pocketedIdsSet = new Set<string>();
      let strikerFouled = false;
      let frameTicks = 0;

      const finishShot = async () => {
        isSimulatingRef.current = false;
        setIsSimulating(false);
        const nextState = evaluateCarromShotResult(
          shotState,
          simCoins,
          Array.from(pocketedIdsSet),
          strikerFouled
        );
        if (nextState.status === 'won') {
          playHomeWinSound();
        }
        if (gameMode === 'computer' || gameMode === 'local' || gameMode === 'practice') {
          setLocalGameState(nextState);
        } else if (activeRoom?.id) {
          try {
            await submitCarromShotResult(activeRoom.id, nextState);
          } catch (err) {
            console.warn('Carrom shot sync error:', err);
          }
        }
      };

      let lastTs: number | null = null;

      const stepFrame = (now: number) => {
        frameTicks++;
        const elapsedSec =
          lastTs === null ? 1 / 60 : Math.min(0.045, Math.max(0.008, (now - lastTs) / 1000));
        lastTs = now;
        const subSteps = 3;
        const subDt = elapsedSec / subSteps;

        let atRest = false;
        for (let s = 0; s < subSteps; s++) {
          const stepRes = stepCarromPhysics(simCoins, simStriker, subDt);
          simCoins = stepRes.coins;
          simStriker = stepRes.striker;
          stepRes.newlyPocketedIds.forEach((id) => {
            if (!pocketedIdsSet.has(id)) {
              const coinHit = simCoins.find((c) => c.id === id);
              playCarromPocketSound(coinHit?.type === 'q');
            }
            pocketedIdsSet.add(id);
          });
          if (stepRes.strikerPocketedNow) strikerFouled = true;
          atRest = stepRes.isAtRest;
          if (atRest) break;
        }

        renderBoardCanvas(simCoins, simStriker, { activeSide: side, showAimGuide: false });

        if (atRest || frameTicks > 360) {
          animFrameRef.current = null;
          void finishShot();
          return;
        }

        animFrameRef.current = requestAnimationFrame(stepFrame);
      };

      animFrameRef.current = requestAnimationFrame(stepFrame);
    },
    [activeRoom?.id, gameMode, renderBoardCanvas]
  );

  // Trigger Human Shot from button/slider
  const handleManualStrike = () => {
    if (!canHumanShoot || !activeState) return;
    const rad = (aimAngleDeg * Math.PI) / 180;
    const speed = 520 + (shotPowerPct / 100) * 900;
    executePhysicsShot(
      activeState,
      strikerSliderPos,
      currentSide,
      Math.cos(rad) * speed,
      Math.sin(rad) * speed
    );
  };

  // Trigger AI Bot turn automatically
  useEffect(() => {
    if (viewMode !== 'game' || !activeState || activeState.status !== 'active') return;
    if (isSimulatingRef.current || isSimulating) return;
    const turnPlayer = activeState.players[activeState.activePlayerIndex];
    if (!turnPlayer?.isComputer) return;

    const botSide = getSideForPlayer(turnPlayer, activeState.players.length);
    const timer = window.setTimeout(() => {
      const botShot = computeBotCarromShot(activeState, botSide, turnPlayer.team);
      setStrikerSliderPos(botShot.sliderPos);
      executePhysicsShot(activeState, botShot.sliderPos, botSide, botShot.vx, botShot.vy);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [activeState, executePhysicsShot, isSimulating, viewMode]);

  // Pointer drag slingshot & baseline positioning across all 4 board edges
  const getBoardCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 350, y: 350 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CARROM_BOARD_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CARROM_BOARD_SIZE,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canHumanShoot || !activeState || !currentPlayer) return;
    const pt = getBoardCoords(e);
    const origin = getBaselineCoordsForSide(currentSide, strikerSliderPos);

    if (Math.hypot(pt.x - origin.x, pt.y - origin.y) <= 45) {
      dragStartRef.current = { x: origin.x, y: origin.y };
    } else if (origin.axis === 'x' && Math.abs(pt.y - origin.y) <= 24 && pt.x >= CARROM_BASELINE_MIN && pt.x <= CARROM_BASELINE_MAX) {
      const nextPos = clampBaselinePos(pt.x);
      setStrikerSliderPos(nextPos);
      dragStartRef.current = { x: nextPos, y: origin.y };
    } else if (origin.axis === 'y' && Math.abs(pt.x - origin.x) <= 24 && pt.y >= CARROM_BASELINE_MIN && pt.y <= CARROM_BASELINE_MAX) {
      const nextPos = clampBaselinePos(pt.y);
      setStrikerSliderPos(nextPos);
      dragStartRef.current = { x: origin.x, y: nextPos };
    } else {
      dragStartRef.current = { x: origin.x, y: origin.y };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current || !canHumanShoot) return;
    const pt = getBoardCoords(e);
    const rawDx = dragStartRef.current.x - pt.x;
    const rawDy = dragStartRef.current.y - pt.y;
    const mag = Math.hypot(rawDx, rawDy);
    if (mag < 8) {
      setDragAimVector(null);
      return;
    }
    const power = Math.min(100, Math.max(20, Math.round((mag / 160) * 100)));
    const deg = Math.round((Math.atan2(rawDy, rawDx) * 180) / Math.PI);
    setAimAngleDeg(deg);
    setShotPowerPct(power);
    setDragAimVector({ dx: rawDx, dy: rawDy, powerPct: power });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const vec = dragAimVector;
    dragStartRef.current = null;
    if (vec && canHumanShoot && activeState) {
      const len = Math.max(1, Math.hypot(vec.dx, vec.dy));
      const speed = 520 + (vec.powerPct / 100) * 900;
      executePhysicsShot(
        activeState,
        strikerSliderPos,
        currentSide,
        (vec.dx / len) * speed,
        (vec.dy / len) * speed
      );
    }
    setDragAimVector(null);
  };

  const resetMatchMeta = () => {
    historySavedKeyRef.current = null;
    rewardClaimedKeyRef.current = null;
    setEarnedBanner(null);
    setMatchTimeLeftSec(MATCH_TIME_LIMIT_SEC);
    matchStartedAtRef.current = Date.now();
  };

  // Start Bot Match (Strictly 2P or 3P)
  const handleStartComputerGame = (mode: '2p' | '3p') => {
    const sides = getSideSequenceStartingAt(preferredSide, mode === '3p' ? 3 : 2);
    const players: CarromPlayer[] =
      mode === '2p'
        ? [
            {
              uid,
              name: user.name || 'You',
              avatar: user.avatar || '',
              ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
              team: 'w',
              seat: 0,
              side: sides[0],
              isComputer: false,
            },
            {
              uid: 'ai_striker_1',
              name: 'NEXORA Striker AI',
              avatar: '',
              team: 'b',
              seat: 1,
              side: sides[1],
              isComputer: true,
            },
          ]
        : [
            {
              uid,
              name: user.name || 'You',
              avatar: user.avatar || '',
              ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
              team: 'w',
              seat: 0,
              side: sides[0],
              isComputer: false,
            },
            {
              uid: 'ai_striker_1',
              name: 'Striker Bot Alpha',
              avatar: '',
              team: 'b',
              seat: 1,
              side: sides[1],
              isComputer: true,
            },
            {
              uid: 'ai_striker_2',
              name: 'Striker Bot Beta',
              avatar: '',
              team: 'w',
              seat: 2,
              side: sides[2],
              isComputer: true,
            },
          ];

    const initScores: Record<string, number> = {};
    players.forEach((p) => {
      initScores[p.uid] = 0;
    });

    resetMatchMeta();
    setGameMode('computer');
    setActiveRoom(null);
    setLocalGameState({
      mode,
      players,
      activePlayerIndex: 0,
      turnTeam: 'w',
      coins: createInitialCarromCoins(),
      queenState: 'on_board',
      queenPendingTeam: null,
      queenPendingUid: null,
      queenCoveredByUid: null,
      scoreW: 0,
      scoreB: 0,
      playerScores: initScores,
      status: 'active',
      lastAction:
        mode === '3p'
          ? '3-Player Carrom vs 2 Bots ready! Highest coin score wins.'
          : '2-Player Carrom vs Striker AI ready! Break with White coins.',
      shotCount: 0,
    });
    setViewMode('game');
  };

  // Start Local Pass & Play (Strictly 2P or 3P)
  const handleStartLocalPassAndPlay = (mode: '2p' | '3p' = '2p') => {
    const sides = getSideSequenceStartingAt(preferredSide, mode === '3p' ? 3 : 2);
    const players: CarromPlayer[] =
      mode === '2p'
        ? [
            {
              uid,
              name: user.name || 'Player 1',
              avatar: user.avatar || '',
              ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
              team: 'w',
              seat: 0,
              side: sides[0],
              isComputer: false,
            },
            {
              uid: 'local_p2',
              name: 'Player 2',
              avatar: '',
              team: 'b',
              seat: 1,
              side: sides[1],
              isComputer: false,
            },
          ]
        : [
            {
              uid,
              name: user.name || 'Player 1',
              avatar: user.avatar || '',
              ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
              team: 'w',
              seat: 0,
              side: sides[0],
              isComputer: false,
            },
            {
              uid: 'local_p2',
              name: 'Player 2',
              avatar: '',
              team: 'b',
              seat: 1,
              side: sides[1],
              isComputer: false,
            },
            {
              uid: 'local_p3',
              name: 'Player 3',
              avatar: '',
              team: 'w',
              seat: 2,
              side: sides[2],
              isComputer: false,
            },
          ];

    const initScores: Record<string, number> = {};
    players.forEach((p) => {
      initScores[p.uid] = 0;
    });

    resetMatchMeta();
    setGameMode('local');
    setActiveRoom(null);
    setLocalGameState({
      mode,
      players,
      activePlayerIndex: 0,
      turnTeam: 'w',
      coins: createInitialCarromCoins(),
      queenState: 'on_board',
      queenPendingTeam: null,
      queenPendingUid: null,
      queenCoveredByUid: null,
      scoreW: 0,
      scoreB: 0,
      playerScores: initScores,
      status: 'active',
      lastAction:
        mode === '3p'
          ? '3-Player Pass & Play ready! Clockwise turns around the 4-sided board.'
          : '2-Player Pass & Play ready! Player 1 (White) breaks first.',
      shotCount: 0,
    });
    setViewMode('game');
  };

  const handleStartPracticeMode = () => {
    const players: CarromPlayer[] = [
      {
        uid,
        name: user.name || 'Solo Striker',
        avatar: user.avatar || '',
        ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
        team: 'w',
        seat: 0,
        side: preferredSide,
        isComputer: false,
      },
    ];

    resetMatchMeta();
    setGameMode('practice');
    setActiveRoom(null);
    setLocalGameState({
      mode: 'practice',
      players,
      activePlayerIndex: 0,
      turnTeam: 'w',
      coins: createInitialCarromCoins(),
      queenState: 'on_board',
      queenPendingTeam: null,
      queenPendingUid: null,
      queenCoveredByUid: null,
      scoreW: 0,
      scoreB: 0,
      playerScores: { [uid]: 0 },
      status: 'active',
      lastAction: `Solo Practice Mode (${preferredSide.toUpperCase()} edge) ready! Sink any coins and cover the Queen.`,
      shotCount: 0,
    });
    setViewMode('game');
  };

  const handleCreateOnlineRoom = async (invitedPeer?: ChatDirectoryUser, isPublic = false) => {
    if (!isAuthenticated || !user.uid) {
      setLobbyError('Please sign in with Google to host online Carrom multiplayer rooms.');
      return;
    }
    setLobbyError(null);
    setLobbyStatus(null);
    setCreatingRoom(true);
    try {
      const room = await createCarromRoom({
        host: {
          uid: user.uid,
          name: user.name,
          avatar: user.avatar,
          avatarKey: userAvatarKey,
        },
        invitedPeer: invitedPeer
          ? {
              uid: invitedPeer.uid,
              name: invitedPeer.name,
              avatar: invitedPeer.photoURL || '',
              avatarKey: invitedPeer.avatarKey,
            }
          : undefined,
        mode: boardType,
        isPublic,
        preferredSide,
      });
      resetMatchMeta();
      setActiveRoom(room);
      setGameMode('online');
      setViewMode('game');
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to create Carrom room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handlePublicMatchmaking = async () => {
    if (!isAuthenticated || !user.uid) {
      setLobbyError('Please sign in with Google to join Public Matchmaking.');
      return;
    }
    setLobbyError(null);
    setMatchmakingBusy(true);
    try {
      const room = await findOrCreatePublicCarromRoom({
        user: {
          uid: user.uid,
          name: user.name,
          avatar: user.avatar,
          avatarKey: userAvatarKey,
        },
        mode: boardType,
        preferredSide,
      });
      resetMatchMeta();
      setActiveRoom(room);
      setGameMode('online');
      setViewMode('game');
    } catch (err: any) {
      setLobbyError(err?.message || 'Public matchmaking failed.');
    } finally {
      setMatchmakingBusy(false);
    }
  };

  const handleCancelCarromRoom = async (roomId: string) => {
    setLobbyError(null);
    try {
      await cancelCarromRoom(roomId);
      if (typeof window !== 'undefined' && window.localStorage.getItem('nexora_last_carrom_room') === roomId) {
        window.localStorage.removeItem('nexora_last_carrom_room');
      }
      if (activeRoom?.id === roomId) {
        setActiveRoom(null);
        setViewMode('lobby');
      }
      setLobbyStatus('Carrom room invitation cancelled.');
      setTimeout(() => setLobbyStatus(null), 3000);
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to cancel Carrom room.');
    }
  };

  const handleJoinByCode = async () => {
    if (!isAuthenticated || !user.uid) {
      setLobbyError('Please sign in to join online Carrom rooms.');
      return;
    }
    const clean = roomCodeInput.trim().toUpperCase();
    if (!clean) return;
    setLobbyError(null);
    setJoiningRoom(true);
    try {
      const found = await findCarromRoomByCode(clean);
      if (!found) {
        setLobbyError(`No Carrom room found with code "${clean}".`);
        return;
      }
      const joined = await joinCarromRoom(found, {
        uid: user.uid,
        name: user.name,
        avatar: user.avatar,
        avatarKey: userAvatarKey,
      });
      resetMatchMeta();
      setActiveRoom(joined);
      setGameMode('online');
      setViewMode('game');
      setRoomCodeInput('');
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to join Carrom room.');
    } finally {
      setJoiningRoom(false);
    }
  };

  const handleRematch = async () => {
    if (gameMode === 'practice') {
      handleStartPracticeMode();
      return;
    }
    if (gameMode === 'computer') {
      handleStartComputerGame(activeState?.mode === '3p' ? '3p' : '2p');
      return;
    }
    if (gameMode === 'local') {
      handleStartLocalPassAndPlay(activeState?.mode === '3p' ? '3p' : '2p');
      return;
    }
    if (activeRoom && user.uid) {
      const rematch = await createRematchCarromRoom(activeRoom, {
        uid: user.uid,
        name: user.name,
        avatar: user.avatar,
        avatarKey: userAvatarKey,
      });
      resetMatchMeta();
      setActiveRoom(rematch);
    }
  };

  const handleCopyCode = () => {
    if (!activeRoom?.roomCode) return;
    navigator.clipboard.writeText(activeRoom.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      data-testid="carrom-game-modal"
      className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-1.5 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-6xl bg-slate-900 text-slate-100 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[97vh]">
        {/* Header */}
        <header className="px-3 sm:px-5 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-2">
                <span>NEXORA Carrom Striker (2–3P)</span>
                {activeRoom?.roomCode && gameMode === 'online' && (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-cyan-300 border border-slate-700 cursor-pointer"
                  >
                    <span>Code: {activeRoom.roomCode}</span>
                    {copiedCode ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                4-Sided Seating • 2–3 Players Max • Public Matchmaking &amp; AI Bots
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {viewMode === 'game' && (
              <div className="px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-xs font-mono font-bold text-amber-300 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                <span>{formatTimer(matchTimeLeftSec)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMuted(next);
                setGameAudioMuted(next);
              }}
              aria-label={soundMuted ? 'Unmute Carrom sounds' : 'Mute Carrom sounds'}
              title={soundMuted ? 'Unmute Sounds' : 'Mute Sounds'}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
            {viewMode === 'game' &&
              gameMode === 'online' &&
              activeRoom &&
              activeRoom.players.some((p) => !p.isComputer && p.uid !== uid) && (
                <button
                  type="button"
                  onClick={() => {
                    const humanPeers = activeRoom.players.filter((p) => !p.isComputer && p.uid !== uid);
                    if (humanPeers.length > 0 && !reportTargetUid) {
                      setReportTargetUid(humanPeers[0].uid);
                    }
                    setReportModalOpen((prev) => !prev);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/70 text-xs font-bold text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              )}
            {viewMode === 'game' && (
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.localStorage.removeItem('nexora_last_carrom_room');
                  }
                  setViewMode('lobby');
                  setReportModalOpen(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                ← Carrom Lobby
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Carrom Arena"
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/20 text-slate-300 hover:text-rose-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          {viewMode === 'lobby' ? (
            <div className="space-y-6">
              {lobbyError && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 font-semibold">
                  {lobbyError}
                </div>
              )}
              {lobbyStatus && (
                <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 font-semibold">
                  {lobbyStatus}
                </div>
              )}

              {/* Reconnect Banner for active Carrom match */}
              {myRooms.some((r) => r.status === 'active') && (
                <div className="p-3.5 rounded-2xl bg-cyan-950/50 border border-cyan-500/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RotateCcw className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white">
                        Ongoing Carrom Match Ready ({myRooms.find((r) => r.status === 'active')?.roomCode})
                      </p>
                      <p className="text-[11px] text-cyan-200 truncate">
                        {myRooms.find((r) => r.status === 'active')?.players.map((p) => p.name).join(' vs ')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const active = myRooms.find((r) => r.status === 'active');
                      if (active) {
                        setActiveRoom(active);
                        setGameMode('online');
                        setViewMode('game');
                      }
                    }}
                    className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Reconnect
                  </button>
                </div>
              )}

              {/* Incoming Carrom Challenges */}
              {incomingInvites.length > 0 && (
                <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/40 space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                    Incoming Carrom Invites ({incomingInvites.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {incomingInvites.map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DynamicUserAvatar
                            alt={inv.hostName}
                            src={inv.hostAvatar}
                            avatarKey={inv.hostAvatarKey}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{inv.hostName}</p>
                            <p className="text-[11px] text-slate-400">
                              Room {inv.roomCode} • {inv.mode.toUpperCase()}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const room = await respondToCarromInvite(
                                inv,
                                {
                                  uid: user.uid || uid,
                                  name: user.name,
                                  avatar: user.avatar,
                                  avatarKey: userAvatarKey,
                                },
                                true
                              );
                              if (room) {
                                resetMatchMeta();
                                setActiveRoom(room);
                                setGameMode('online');
                                setViewMode('game');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              respondToCarromInvite(
                                inv,
                                {
                                  uid: user.uid || uid,
                                  name: user.name,
                                  avatar: user.avatar,
                                },
                                false
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Modes + Online Matchmaking */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Cpu className="w-5 h-5 text-cyan-400" />
                      <h3 className="text-sm font-extrabold">AI Bots, Pass &amp; Play &amp; Practice</h3>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400">
                    Choose your board edge and compete in classic 2-Player duels, 3-Player clockwise battles, or solo Queen-cover drills.
                  </p>

                  {/* 4-Sided Edge Preference */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-bold mr-1">Your Edge:</span>
                    {(['south', 'west', 'north', 'east'] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        data-testid={`carrom-side-${side}`}
                        onClick={() => setPreferredSide(side)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                          preferredSide === side
                            ? 'bg-cyan-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {side}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="carrom-start-bot-2p"
                      onClick={() => handleStartComputerGame('2p')}
                      className="py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      2P vs Striker Bot
                    </button>
                    <button
                      type="button"
                      data-testid="carrom-start-bot-3p"
                      onClick={() => handleStartComputerGame('3p')}
                      className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      3P vs 2 Bots
                    </button>
                    <button
                      type="button"
                      data-testid="carrom-start-local-2p"
                      onClick={() => handleStartLocalPassAndPlay('2p')}
                      className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      2P Pass &amp; Play
                    </button>
                    <button
                      type="button"
                      data-testid="carrom-start-local-3p"
                      onClick={() => handleStartLocalPassAndPlay('3p')}
                      className="py-2.5 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      3P Pass &amp; Play
                    </button>
                    <button
                      type="button"
                      data-testid="carrom-start-practice"
                      onClick={handleStartPracticeMode}
                      className="col-span-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Solo Practice Mode (Free Aim &amp; Queen Cover)
                    </button>
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-sm font-extrabold">Online &amp; Public Matchmaking (2–3P)</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 font-semibold">Table Size:</span>
                    {(['2p', '3p'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`carrom-format-${m}`}
                        onClick={() => setBoardType(m)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          boardType === m
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {m === '2p' ? '2 Players' : '3 Players'}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="carrom-public-match-btn"
                      disabled={matchmakingBusy}
                      onClick={handlePublicMatchmaking}
                      className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:opacity-95 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{matchmakingBusy ? 'Finding Table...' : `Public Match (${boardType.toUpperCase()})`}</span>
                    </button>
                    <button
                      type="button"
                      disabled={creatingRoom}
                      onClick={() => handleCreateOnlineRoom(undefined, false)}
                      className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {creatingRoom ? 'Creating...' : 'Create Private Room'}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter Room Code (e.g. X7K2P9)"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      disabled={joiningRoom || !roomCodeInput.trim()}
                      onClick={handleJoinByCode}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Join</span>
                    </button>
                  </div>

                  {/* Open Public Tables */}
                  {publicRooms.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        Open Public Tables ({publicRooms.length})
                      </p>
                      <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1">
                        {publicRooms.slice(0, 4).map((rm) => (
                          <div
                            key={rm.id}
                            className="p-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate font-semibold">
                              {rm.hostName} • {rm.mode.toUpperCase()} ({rm.players.length}/{rm.maxPlayers})
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!user.uid) return;
                                const joined = await joinCarromRoom(rm, {
                                  uid: user.uid,
                                  name: user.name,
                                  avatar: user.avatar,
                                  avatarKey: userAvatarKey,
                                });
                                resetMatchMeta();
                                setActiveRoom(joined);
                                setGameMode('online');
                                setViewMode('game');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer shrink-0"
                            >
                              Join Table
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Challenge a Friend + Recent Match History */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      Challenge a Friend to Carrom
                    </h4>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={friendSearch}
                        onChange={(e) => setFriendSearch(e.target.value)}
                        placeholder="Search name or @username..."
                        className="pl-7 pr-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] outline-none"
                      />
                    </div>
                  </div>
                  {selectablePeers.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      {isAuthenticated
                        ? 'No matching peers online right now.'
                        : 'Sign in with Google to invite friends.'}
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {selectablePeers.slice(0, 10).map((peer) => (
                        <div
                          key={peer.uid}
                          className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DynamicUserAvatar
                              alt={peer.name}
                              src={peer.photoURL}
                              avatarKey={peer.avatarKey}
                              size="sm"
                              isOnline={peer.online}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{peer.name}</p>
                              <p className="text-[10px] text-slate-400 truncate">
                                @{peer.username || 'scholar'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={creatingRoom}
                            onClick={() => handleCreateOnlineRoom(peer, false)}
                            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-[11px] font-bold text-white cursor-pointer shrink-0"
                          >
                            Invite ({boardType.toUpperCase()})
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    Active Rooms &amp; Match History ({myRooms.length} Rooms / {matchHistory.length} Matches)
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {myRooms.map((rm) => (
                      <div
                        key={rm.id}
                        className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            Room {rm.roomCode} ({rm.players.length}/{rm.maxPlayers})
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Score W {rm.gameState.scoreW} : B {rm.gameState.scoreB} • {rm.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {rm.status === 'waiting' && rm.hostUid === uid && (
                            <button
                              type="button"
                              onClick={() => handleCancelCarromRoom(rm.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-950/80 border border-rose-700/60 text-rose-300 text-[11px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRoom(rm);
                              setGameMode('online');
                              setViewMode('game');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                    {matchHistory.map((m) => (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] flex items-center justify-between"
                      >
                        <span className="truncate font-semibold">{m.playerNames.join(' vs ')}</span>
                        <span className="font-mono text-cyan-300 shrink-0">
                          {m.winnerTeam === 'w' ? 'White' : 'Black'} ({m.scoreW}-{m.scoreB})
                        </span>
                      </div>
                    ))}
                    {myRooms.length === 0 && matchHistory.length === 0 && (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        Create a room or start a bot match to see live Carrom history here.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ACTIVE 4-SIDED CARROM BOARD */
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-6 items-start justify-center">
              {/* Left: Players Strip + Responsive Canvas Carrom Board */}
              <div className="flex flex-col items-center space-y-2.5 w-full">
                <div className="w-full max-w-[min(90vw,540px)] flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-950/90 border border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <DynamicUserAvatar
                      alt={currentPlayer?.name || 'Player'}
                      src={currentPlayer?.avatar}
                      avatarKey={currentPlayer?.uid === uid ? userAvatarKey : currentPlayer?.avatarKey}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate text-white">
                        {currentPlayer?.name || 'Player'}
                      </p>
                      <p className="text-[10px] text-cyan-300 font-bold">
                        {gameMode === 'practice'
                          ? `Solo Practice • ${currentSide.toUpperCase()} edge`
                          : `${currentSide.toUpperCase()} Edge Turn`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-black tabular-nums">
                    {activeState?.mode === '3p' ? (
                      (activeState.players || []).map((p, idx) => (
                        <span
                          key={p.uid}
                          className={`px-2 py-0.5 rounded-lg ${
                            idx === activeState.activePlayerIndex
                              ? 'bg-cyan-600 text-white'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          P{idx + 1}: {activeState.playerScores?.[p.uid] ?? 0}
                        </span>
                      ))
                    ) : (
                      <>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-white">
                          {gameMode === 'practice' ? `Pts: ${activeState?.scoreW ?? 0}` : `W ${activeState?.scoreW ?? 0}`}
                        </span>
                        {gameMode !== 'practice' && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300">
                            B {activeState?.scoreB ?? 0}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="relative w-full max-w-[min(90vw,540px)] aspect-square rounded-2xl overflow-hidden shadow-2xl border-2 border-amber-800/80 bg-amber-950">
                  <canvas
                    ref={canvasRef}
                    data-testid="carrom-board-canvas"
                    data-simulating={isSimulating ? 'true' : 'false'}
                    width={CARROM_BOARD_SIZE}
                    height={CARROM_BOARD_SIZE}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    className="w-full h-full touch-none cursor-crosshair block"
                  />
                </div>
                <p className="text-[11px] text-slate-400 text-center max-w-[min(90vw,540px)]">
                  Drag back along the highlighted {currentSide.toUpperCase()} edge OR fine-tune striker, angle &amp; power below.
                </p>
              </div>

              {/* Right: Scores, Striker Controls, Players & Winner Banner */}
              <div className="space-y-4">
                {reportNotice && (
                  <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-600/50 text-xs font-bold text-emerald-200 flex items-center justify-between">
                    <span>{reportNotice}</span>
                    <button type="button" onClick={() => setReportNotice(null)} className="underline cursor-pointer">Dismiss</button>
                  </div>
                )}

                {reportModalOpen && activeRoom && (
                  <div className="p-4 rounded-2xl bg-slate-950 border border-rose-500/50 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-rose-400 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" />
                        Report Player Fair-Play Violation
                      </span>
                      <button type="button" onClick={() => setReportModalOpen(false)} className="text-slate-400 cursor-pointer">Close</button>
                    </div>
                    <select
                      value={reportTargetUid}
                      onChange={(e) => setReportTargetUid(e.target.value)}
                      className="w-full p-2 rounded-xl bg-slate-900 border border-slate-700 font-semibold outline-none"
                    >
                      {activeRoom.players
                        .filter((p) => !p.isComputer && p.uid !== uid)
                        .map((p) => (
                          <option key={p.uid} value={p.uid}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full p-2 rounded-xl bg-slate-900 border border-slate-700 font-semibold outline-none"
                    >
                      <option value="Stalling / Time-wasting">Stalling / Time-wasting</option>
                      <option value="Abusive conduct or griefing">Abusive conduct or griefing</option>
                      <option value="Intentional disconnect">Intentional disconnect</option>
                    </select>
                    <button
                      type="button"
                      disabled={reportSubmitting || !reportTargetUid}
                      onClick={async () => {
                        const target = activeRoom.players.find((p) => p.uid === reportTargetUid);
                        if (!target || !user.uid) return;
                        setReportSubmitting(true);
                        try {
                          await submitGameBehaviorReport({
                            gameType: 'carrom',
                            roomId: activeRoom.id,
                            roomCode: activeRoom.roomCode,
                            reporterUid: user.uid,
                            reporterName: user.name,
                            reportedUid: target.uid,
                            reportedName: target.name,
                            reason: reportReason,
                          });
                          setReportModalOpen(false);
                          setReportNotice(`Reported ${target.name} to NEXORA Moderation.`);
                        } finally {
                          setReportSubmitting(false);
                        }
                      }}
                      className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {reportSubmitting ? 'Submitting...' : 'Submit Report'}
                    </button>
                  </div>
                )}

                {gameMode === 'online' &&
                  activeRoom?.status === 'active' &&
                  activeRoom.players.some(
                    (p) => !p.isComputer && p.uid !== uid && directoryUsers.find((u) => u.uid === p.uid)?.online === false
                  ) && (
                    <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-600/50 text-xs font-bold text-amber-200 flex items-center gap-2">
                      <WifiOff className="w-4 h-4 shrink-0" />
                      <span>An opponent appears offline — Carrom board is preserved for reconnect.</span>
                    </div>
                  )}

                {gameMode === 'online' && activeRoom && activeState?.status === 'waiting' && (
                  <div className="p-4 rounded-2xl bg-indigo-950/50 border border-indigo-500/40 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-indigo-200">
                        Waiting for players ({activeRoom.players.length}/{activeRoom.maxPlayers})
                      </span>
                      <div className="flex items-center gap-2">
                        {activeRoom.hostUid === uid && activeRoom.players.length >= 2 && (
                          <button
                            type="button"
                            onClick={() => startCarromRoomNow(activeRoom)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            Start Now
                          </button>
                        )}
                        {activeRoom.hostUid === uid && (
                          <button
                            type="button"
                            onClick={() => handleCancelCarromRoom(activeRoom.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-950/80 border border-rose-600/60 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            Cancel Room
                          </button>
                        )}
                      </div>
                    </div>
                    {activeRoom.hostUid === uid &&
                      activeRoom.players.length < activeRoom.maxPlayers &&
                      selectablePeers.filter((f) => !activeRoom.players.some((p) => p.uid === f.uid)).length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-300 flex items-center gap-1">
                            <UserPlus className="w-3 h-3" />
                            Invite Friends ({activeRoom.maxPlayers - activeRoom.players.length} seat left)
                          </p>
                          <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                            {selectablePeers
                              .filter((f) => !activeRoom.players.some((p) => p.uid === f.uid))
                              .slice(0, 6)
                              .map((peer) => {
                                const alreadyInvited = (activeRoom.invitedUids || []).includes(peer.uid);
                                return (
                                  <div key={peer.uid} className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-900/80">
                                    <span className="truncate font-semibold text-[11px]">{peer.name} (@{peer.username})</span>
                                    <button
                                      type="button"
                                      disabled={alreadyInvited}
                                      onClick={() =>
                                        invitePeerToCarromRoom({
                                          room: activeRoom,
                                          host: { uid, name: user.name, avatar: user.avatar },
                                          peer: { uid: peer.uid, name: peer.name },
                                        })
                                      }
                                      className="px-2 py-0.5 rounded bg-cyan-500 text-slate-950 text-[10px] font-black disabled:opacity-50 cursor-pointer"
                                    >
                                      {alreadyInvited ? 'Invited' : 'Invite'}
                                    </button>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}
                  </div>
                )}

                {/* Scoreboard */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                    <p className="text-[11px] font-bold text-slate-400 uppercase">White Coins Cleared</p>
                    <p
                      data-testid="carrom-score-white"
                      className="text-2xl font-black text-white tabular-nums mt-0.5"
                    >
                      {activeState?.scoreW ?? 0}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Coins left:{' '}
                      {activeState?.coins.filter((c) => c.type === 'w' && !c.pocketed).length ?? 9}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                    <p className="text-[11px] font-bold text-slate-400 uppercase">Black Coins Cleared</p>
                    <p
                      data-testid="carrom-score-black"
                      className="text-2xl font-black text-amber-300 tabular-nums mt-0.5"
                    >
                      {activeState?.scoreB ?? 0}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Coins left:{' '}
                      {activeState?.coins.filter((c) => c.type === 'b' && !c.pocketed).length ?? 9}
                    </p>
                  </div>
                </div>

                {/* Queen & Turn Status */}
                <div
                  data-testid="carrom-turn-status"
                  className="p-3.5 rounded-2xl bg-slate-950 border border-indigo-500/30 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-cyan-300">
                      {activeState?.status === 'waiting'
                        ? 'Waiting for opponent to join...'
                        : activeState?.status === 'won'
                        ? 'Match Completed'
                        : isSimulating
                        ? 'Shot in motion...'
                        : `Turn: ${currentPlayer?.name || 'Player'} (${currentSide.toUpperCase()})`}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                      Queen:{' '}
                      {activeState?.queenState === 'pending_cover'
                        ? 'NEEDS COVER'
                        : activeState?.queenState === 'covered_w'
                        ? 'White (+3)'
                        : activeState?.queenState === 'covered_b'
                        ? 'Black (+3)'
                        : 'On Board'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{activeState?.lastAction}</p>
                </div>

                {/* Winner Banner & Rematch */}
                {activeState?.status === 'won' && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 to-emerald-500/20 border border-amber-400/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-amber-300 font-extrabold text-sm">
                        <Trophy className="w-5 h-5" />
                        <span>
                          {activeState.mode === '3p'
                            ? `${activeState.players.find((p) => p.uid === activeState.winnerUid)?.name || 'Top Scorer'} Wins 3P Carrom!`
                            : `${activeState.winnerTeam === 'w' ? 'White Team' : 'Black Team'} Wins Carrom!`}
                        </span>
                      </div>
                      {earnedBanner && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-200 text-xs font-black">
                          <Coins className="w-3.5 h-3.5" />
                          +{earnedBanner.coins} Coins • +{earnedBanner.xp} XP
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleRematch}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Play Carrom Rematch</span>
                    </button>
                  </div>
                )}

                {/* Manual Precision Striker Controls */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold flex items-center gap-1.5 text-slate-200">
                      <Crosshair className="w-4 h-4 text-cyan-400" />
                      <span>Striker Precision Controls ({currentSide.toUpperCase()} Edge)</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      Shot #{(activeState?.shotCount ?? 0) + 1}
                    </span>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>
                        {currentBaselineMeta.axis === 'x'
                          ? 'Horizontal Baseline Position'
                          : 'Vertical Baseline Position'}
                      </span>
                      <span className="font-mono">{strikerSliderPos}px</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Striker Baseline Position"
                      min={CARROM_BASELINE_MIN}
                      max={CARROM_BASELINE_MAX}
                      value={strikerSliderPos}
                      disabled={!canHumanShoot}
                      onChange={(e) => setStrikerSliderPos(Number(e.target.value))}
                      className="w-full accent-cyan-400 cursor-pointer disabled:opacity-40"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Aim Angle</span>
                      <span className="font-mono">{aimAngleDeg}°</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Carrom Aim Angle"
                      min={-180}
                      max={180}
                      value={aimAngleDeg}
                      disabled={!canHumanShoot}
                      onChange={(e) => setAimAngleDeg(Number(e.target.value))}
                      className="w-full accent-indigo-400 cursor-pointer disabled:opacity-40"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Strike Power</span>
                      <span className="font-mono">{shotPowerPct}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Carrom Strike Power"
                      min={25}
                      max={100}
                      value={shotPowerPct}
                      disabled={!canHumanShoot}
                      onChange={(e) => setShotPowerPct(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer disabled:opacity-40"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="carrom-strike-btn"
                    disabled={!canHumanShoot}
                    onClick={handleManualStrike}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:opacity-95 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isSimulating ? 'Coins Moving...' : 'Strike Striker'}</span>
                  </button>
                </div>

                {/* Seated Players Roster (2-3 Players Max) */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Seated Players ({activeState?.players.length || 0}/3 Max)
                  </p>
                  <div className="space-y-2">
                    {(activeState?.players || []).map((p, idx) => {
                      const isTurn = activeState?.activePlayerIndex === idx && activeState.status === 'active';
                      const pSide = getSideForPlayer(p, activeState?.players.length || 2);
                      const pScore = activeState?.playerScores?.[p.uid];
                      return (
                        <div
                          key={p.uid}
                          className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                            isTurn
                              ? 'bg-cyan-950/40 border-cyan-500/50'
                              : 'bg-slate-900 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DynamicUserAvatar
                              alt={p.name}
                              src={p.avatar}
                              avatarKey={p.uid === uid ? userAvatarKey : p.avatarKey}
                              size="sm"
                              isOnline={
                                p.uid === uid
                                  ? true
                                  : directoryUsers.find((u) => u.uid === p.uid)?.online
                              }
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                {p.name} {p.uid === uid ? '(You)' : ''}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {pSide.toUpperCase()} Edge • Seat #{p.seat + 1}
                                {typeof pScore === 'number' ? ` • ${pScore} pts` : ''}
                              </p>
                            </div>
                          </div>
                          {myPlayer?.uid === p.uid && isTurn && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              YOUR TURN
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
