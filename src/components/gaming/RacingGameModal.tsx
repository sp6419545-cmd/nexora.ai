/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  BellRing,
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Flag,
  Flame,
  Gauge,
  LogIn,
  LogOut,
  Music,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChatDirectoryUser } from '../../types';
import {
  CAR_COLOR_ORDER,
  CAR_DESIGNS,
  CarColorId,
  computeLapProgress,
  computeRaceStandings,
  createInitialRacerState,
  formatOrdinalRank,
  generateTrackItems,
  getCheckpointDistances,
  getRoadCenterOffset,
  mpsToKmh,
  RACE_DISTANCE_METERS,
  RaceControlInput,
  RacerLiveState,
  RACING_CHALLENGE_LEVELS,
  RACING_CIRCUITS,
  RacingChallengeLevel,
  RacingCircuitId,
  RacingDifficulty,
  RacingPlayerMeta,
  RacingPlayMode,
  stepAiBotRacer,
  stepCarSimulation,
  TrackItem,
} from '../../utils/racingEngine';
import {
  activateRacingSession,
  changeRacingPlayerColor,
  completeRacingRoom,
  createRacingRoom,
  createRematchRacingRoom,
  findRacingRoomByCode,
  invitePeerToRacingRoom,
  joinRacingRoom,
  leaveRacingWaitingRoom,
  RacingMatchRecord,
  RacingRacerDoc,
  RacingRoom,
  respondToRacingInvite,
  saveCompletedRacingMatch,
  seedInitialRacerDoc,
  startRacingCountdown,
  subscribeIncomingRacingInvites,
  subscribeMyActiveRacingRooms,
  subscribeRacingHistory,
  subscribeRacingRacers,
  subscribeRacingRoom,
  toggleRacingPlayerReady,
  upsertRacerTelemetry,
} from '../../services/racingService';
import { submitGameBehaviorReport } from '../../services/gameReportService';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';
import {
  getGameAudioVolume,
  isGameAudioMuted,
  isRacingMusicEnabled,
  isRacingSilencerEnabled,
  playRaceBrakeSound,
  playRaceCheckpointSound,
  playRaceCoinSound,
  playRaceCountdownBeep,
  playRaceCrashSound,
  playRaceFinishSound,
  playRaceTurboSound,
  setGameAudioMuted,
  setGameAudioVolume,
  setRacingMusicEnabled,
  setRacingSilencerEnabled,
  startRacingMusic,
  stopRacingEngineAudio,
  stopRacingMusic,
  updateRacingEngineAudio,
} from '../../utils/gameAudio';

interface RacingGameModalProps {
  onClose: () => void;
  initialRoomId?: string | null;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
  color: string;
}

interface LocalRaceConfig {
  mode: Exclude<RacingPlayMode, 'online'>;
  circuitId: RacingCircuitId;
  difficulty: RacingDifficulty;
  laps: number;
  trackSeed: number;
  trackDistance: number;
  raceStartedAtMs: number;
  completed: boolean;
  finishDurationSec: number;
  challengeLevel?: RacingChallengeLevel;
  challengePassed?: boolean;
  botMetas: RacingPlayerMeta[];
  timeTrialTargetSec: number;
}

const LAST_ROOM_STORAGE_KEY = 'nexora_last_racing_room';
const LOGICAL_WIDTH = 560;
const LOGICAL_HEIGHT = 440;
const BASE_ROAD_LEFT_PX = 76;
const ROAD_WIDTH_PX = LOGICAL_WIDTH - BASE_ROAD_LEFT_PX * 2;
const VIEW_METERS_AHEAD = 88;
const VIEW_METERS_BEHIND = 20;
const PIXELS_PER_METER = LOGICAL_HEIGHT / (VIEW_METERS_AHEAD + VIEW_METERS_BEHIND);
const PLAYER_CAR_SCREEN_Y = LOGICAL_HEIGHT - VIEW_METERS_BEHIND * PIXELS_PER_METER;
const PARTICLE_POOL_SIZE = 72;

const BOT_NAMES = ['ApexBot', 'VeloceAI', 'DriftKing', 'TurboNova'];

export const RacingGameModal: React.FC<RacingGameModalProps> = ({
  onClose,
  initialRoomId,
}) => {
  const { user, isAuthenticated, acceptedFriends, directoryUsers, claimGamingReward } = useApp();
  const uid = user.uid || user.id || 'guest_driver';
  const userAvatarKey = user.equippedRewards?.avatarKey;

  const [viewMode, setViewMode] = useState<'lobby' | 'game'>('lobby');
  const [gameMode, setGameMode] = useState<RacingPlayMode>('bot');
  const [selectedCircuit, setSelectedCircuit] = useState<RacingCircuitId>('coastal');
  const [selectedDifficulty, setSelectedDifficulty] = useState<RacingDifficulty>('medium');
  const [selectedLaps, setSelectedLaps] = useState<1 | 2>(1);
  const [botCount, setBotCount] = useState<1 | 2 | 3>(2);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(RACING_CHALLENGE_LEVELS[0].id);
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(4);
  const [preferredColor, setPreferredColor] = useState<CarColorId>('crimson');

  const [activeRoom, setActiveRoom] = useState<RacingRoom | null>(null);
  const [localRaceMeta, setLocalRaceMeta] = useState<LocalRaceConfig | null>(null);
  const [remoteRacersMap, setRemoteRacersMap] = useState<Record<string, RacingRacerDoc>>({});
  const [countdownLabel, setCountdownLabel] = useState<string>('');
  const [checkpointBanner, setCheckpointBanner] = useState<string | null>(null);
  const [rewardClaimResult, setRewardClaimResult] = useState<{
    xpEarned: number;
    coinsEarned: number;
    note?: string;
  } | null>(null);

  const [hudState, setHudState] = useState<{
    speedKmh: number;
    distance: number;
    coins: number;
    hits: number;
    rank: number;
    totalRacers: number;
    boosted: boolean;
    stunned: boolean;
    nitroCharge: number;
    currentLap: number;
    totalLaps: number;
    elapsedSec: number;
  }>({
    speedKmh: 0,
    distance: 0,
    coins: 0,
    hits: 0,
    rank: 1,
    totalRacers: 1,
    boosted: false,
    stunned: false,
    nitroCharge: 100,
    currentLap: 1,
    totalLaps: 1,
    elapsedSec: 0,
  });

  const [soundMuted, setSoundMuted] = useState<boolean>(() => isGameAudioMuted());
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => isRacingMusicEnabled());
  const [silencerEnabled, setSilencerEnabled] = useState<boolean>(() => isRacingSilencerEnabled());
  const [audioVolume, setAudioVolume] = useState<number>(() => getGameAudioVolume());

  const [incomingInvites, setIncomingInvites] = useState<RacingRoom[]>([]);
  const [myRooms, setMyRooms] = useState<RacingRoom[]>([]);
  const [matchHistory, setMatchHistory] = useState<RacingMatchRecord[]>([]);

  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyStatus, setLobbyStatus] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [rematchBusy, setRematchBusy] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTargetUid, setReportTargetUid] = useState('');
  const [reportReason, setReportReason] = useState('Unsportsmanlike conduct / AFK');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controlsRef = useRef<RaceControlInput>({
    left: false,
    right: false,
    up: false,
    down: false,
    nitro: false,
  });
  const localCarRef = useRef<RacerLiveState | null>(null);
  const botCarsRef = useRef<RacerLiveState[]>([]);
  const botCollectedRef = useRef<Record<string, Set<string>>>({});
  const botHitRef = useRef<Record<string, Set<string>>>({});
  const smoothedRemoteRef = useRef<Record<string, { x: number; distance: number; speedMps: number }>>({});
  const remoteRacersRef = useRef<Record<string, RacingRacerDoc>>({});
  const activeRoomRef = useRef<RacingRoom | null>(null);
  const gameModeRef = useRef<RacingPlayMode>(gameMode);
  const localMetaRef = useRef<LocalRaceConfig | null>(localRaceMeta);
  const trackItemsRef = useRef<TrackItem[]>([]);
  const checkpointsRef = useRef<number[]>([]);
  const passedCheckpointsRef = useRef<Set<number>>(new Set());
  const collectedIdsRef = useRef<Set<string>>(new Set());
  const hitIdsRef = useRef<Set<string>>(new Set());
  const animFrameRef = useRef<number | null>(null);
  const lastSyncSentMsRef = useRef<number>(0);
  const lastHudSyncMsRef = useRef<number>(0);
  const lastCountdownBeepRef = useRef<string>('');
  const finishTriggeredRef = useRef<boolean>(false);
  const rewardClaimedKeyRef = useRef<string | null>(null);
  const historySavedKeyRef = useRef<string | null>(null);
  const restoredOnceRef = useRef<boolean>(false);
  const soundMutedRef = useRef<boolean>(soundMuted);
  const silencerRef = useRef<boolean>(silencerEnabled);
  const brakeSoundCooldownRef = useRef<number>(0);
  const particlesRef = useRef<Particle[]>(
    Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      radius: 3,
      color: '#facc15',
    }))
  );

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  useEffect(() => {
    gameModeRef.current = gameMode;
  }, [gameMode]);

  useEffect(() => {
    localMetaRef.current = localRaceMeta;
  }, [localRaceMeta]);

  useEffect(() => {
    remoteRacersRef.current = remoteRacersMap;
  }, [remoteRacersMap]);

  useEffect(() => {
    soundMutedRef.current = soundMuted;
  }, [soundMuted]);

  useEffect(() => {
    silencerRef.current = silencerEnabled;
  }, [silencerEnabled]);

  useEffect(() => {
    if (!isAuthenticated || !user.uid) return;
    const unsubInvites = subscribeIncomingRacingInvites(user.uid, setIncomingInvites);
    const unsubRooms = subscribeMyActiveRacingRooms(user.uid, setMyRooms);
    const unsubHistory = subscribeRacingHistory(user.uid, setMatchHistory);
    return () => {
      unsubInvites();
      unsubRooms();
      unsubHistory();
    };
  }, [isAuthenticated, user.uid]);

  useEffect(() => {
    if (!activeRoom?.id || gameMode !== 'online') return;
    const unsubRoom = subscribeRacingRoom(activeRoom.id, (updated) => {
      if (!updated) {
        setActiveRoom(null);
        setViewMode('lobby');
        setLobbyStatus('The race room was closed by the host.');
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(LAST_ROOM_STORAGE_KEY);
        }
        return;
      }
      setActiveRoom(updated);
    });
    return () => unsubRoom();
  }, [activeRoom?.id, gameMode]);

  useEffect(() => {
    if (!activeRoom?.id || gameMode !== 'online' || !user.uid) return;
    const unsubRacers = subscribeRacingRacers(activeRoom.id, user.uid, (docs) => {
      const nextMap: Record<string, RacingRacerDoc> = {};
      docs.forEach((docItem) => {
        nextMap[docItem.uid] = docItem;
      });
      setRemoteRacersMap(nextMap);
    });
    return () => unsubRacers();
  }, [activeRoom?.id, gameMode, user.uid]);

  useEffect(() => {
    if (!initialRoomId) return;
    const unsub = subscribeRacingRoom(initialRoomId, (room) => {
      if (!room) return;
      setActiveRoom(room);
      setGameMode('online');
      setViewMode('game');
    });
    return () => unsub();
  }, [initialRoomId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated || !user.uid) return;
    if (activeRoom && activeRoom.status !== 'completed') {
      window.localStorage.setItem(LAST_ROOM_STORAGE_KEY, activeRoom.id);
    } else if (activeRoom && activeRoom.status === 'completed') {
      if (window.localStorage.getItem(LAST_ROOM_STORAGE_KEY) === activeRoom.id) {
        window.localStorage.removeItem(LAST_ROOM_STORAGE_KEY);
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
    const savedId = window.localStorage.getItem(LAST_ROOM_STORAGE_KEY);
    const found = savedId
      ? myRooms.find((r) => r.id === savedId && (r.status === 'countdown' || r.status === 'racing'))
      : undefined;
    if (found) {
      restoredOnceRef.current = true;
      setActiveRoom(found);
      setGameMode('online');
      setViewMode('game');
    }
  }, [initialRoomId, activeRoom, isAuthenticated, user.uid, myRooms]);

  useEffect(() => {
    return () => {
      stopRacingMusic();
      stopRacingEngineAudio();
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const activeCircuitId: RacingCircuitId =
    gameMode === 'online'
      ? activeRoom?.circuitId || 'coastal'
      : localRaceMeta?.circuitId || selectedCircuit;

  const activeLaps =
    gameMode === 'online' ? activeRoom?.totalLaps || 1 : localRaceMeta?.laps || selectedLaps;

  const activeSeed =
    gameMode === 'online' ? activeRoom?.trackSeed || 0 : localRaceMeta?.trackSeed || 0;

  const activeDistance =
    gameMode === 'online'
      ? activeRoom?.trackDistance || RACE_DISTANCE_METERS
      : localRaceMeta?.trackDistance || RACE_DISTANCE_METERS;

  const activeDifficulty: RacingDifficulty =
    gameMode === 'online' ? 'medium' : localRaceMeta?.difficulty || selectedDifficulty;

  const raceSessionKey =
    gameMode !== 'online'
      ? localRaceMeta
        ? `local_${localRaceMeta.mode}_${localRaceMeta.trackSeed}_${localRaceMeta.raceStartedAtMs}`
        : ''
      : activeRoom && (activeRoom.status === 'countdown' || activeRoom.status === 'racing')
        ? `online_${activeRoom.id}_${activeRoom.trackSeed}`
        : '';

  useEffect(() => {
    if (!raceSessionKey || !activeSeed) return;
    trackItemsRef.current = generateTrackItems(activeSeed, activeDistance, activeDifficulty);
    checkpointsRef.current = getCheckpointDistances(activeDistance, activeLaps);
    passedCheckpointsRef.current = new Set();
    collectedIdsRef.current = new Set();
    hitIdsRef.current = new Set();
    botCollectedRef.current = {};
    botHitRef.current = {};
    smoothedRemoteRef.current = {};
    finishTriggeredRef.current = false;
    rewardClaimedKeyRef.current = null;
    setRewardClaimResult(null);
    lastCountdownBeepRef.current = '';

    if (gameMode !== 'online' && localRaceMeta) {
      const playerMeta: RacingPlayerMeta = {
        uid,
        name: user.name || 'You',
        avatar: user.avatar || '',
        ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
        color: preferredColor,
        seat: 0,
        isReady: true,
        joinedAtMs: Date.now(),
      };
      localCarRef.current = createInitialRacerState(playerMeta, Date.now());
      botCarsRef.current = localRaceMeta.botMetas.map((bm) => {
        botCollectedRef.current[bm.uid] = new Set();
        botHitRef.current[bm.uid] = new Set();
        return createInitialRacerState(bm, Date.now());
      });
    } else if (activeRoom) {
      botCarsRef.current = [];
      const meMeta =
        activeRoom.players.find((p) => p.uid === uid) ||
        ({
          uid,
          name: user.name || 'Driver',
          avatar: user.avatar || '',
          ...(userAvatarKey ? { avatarKey: userAvatarKey } : {}),
          color: preferredColor,
          seat: 0,
          isReady: true,
          joinedAtMs: Date.now(),
        } as RacingPlayerMeta);

      const existingRemote = remoteRacersRef.current[uid];
      if (existingRemote && existingRemote.distance > 0) {
        localCarRef.current = { ...existingRemote };
      } else {
        const fresh = createInitialRacerState(meMeta, Date.now());
        localCarRef.current = fresh;
        seedInitialRacerDoc(activeRoom, meMeta).catch(() => {});
      }
    }
  }, [raceSessionKey, activeSeed, activeDistance, activeDifficulty, activeLaps]);

  // Background music + Engine loop lifecycle synced with driving state
  useEffect(() => {
    const isDrivingPhase =
      viewMode === 'game' &&
      ((gameMode !== 'online' && Boolean(localRaceMeta) && !localRaceMeta?.completed) ||
        (gameMode === 'online' &&
          (activeRoom?.status === 'countdown' || activeRoom?.status === 'racing')));

    if (isDrivingPhase && !soundMuted && musicEnabled) {
      startRacingMusic();
    } else {
      stopRacingMusic();
    }
    if (!isDrivingPhase || soundMuted) {
      stopRacingEngineAudio();
    }
  }, [viewMode, gameMode, localRaceMeta?.completed, activeRoom?.status, soundMuted, musicEnabled]);

  useEffect(() => {
    if (gameMode !== 'online' || !activeRoom || activeRoom.status !== 'completed') return;
    const key = `race_hist_${activeRoom.id}`;
    if (historySavedKeyRef.current === key) return;
    historySavedKeyRef.current = key;

    if (isAuthenticated && user.uid && activeRoom.hostUid === user.uid && activeRoom.winnerUid) {
      saveCompletedRacingMatch({
        roomId: activeRoom.id,
        players: activeRoom.participantUids,
        playerNames: activeRoom.players.map((p) => p.name),
        winnerUid: activeRoom.winnerUid,
        winnerName: activeRoom.winnerName || 'Winner',
        trackDistance: activeRoom.trackDistance,
        playedAtMs: Date.now(),
      }).catch(() => {});
    }

    // Claim server-verified Coins + XP for authenticated finishers in Online Multiplayer
    const localCar = localCarRef.current;
    if (localCar && rewardClaimedKeyRef.current !== key) {
      rewardClaimedKeyRef.current = key;
      const others = activeRoom.players.map((p) =>
        p.uid === uid ? localCar : remoteRacersRef.current[p.uid] || createInitialRacerState(p)
      );
      const standings = computeRaceStandings(others);
      const rank = Math.max(1, standings.findIndex((r) => r.uid === uid) + 1);
      const durationSec = Math.max(
        5,
        Math.round(((localCar.finishedAtMs || Date.now()) - (activeRoom.raceStartedAtMs || Date.now())) / 1000)
      );
      void claimGamingReward(
        {
          game: 'racing',
          mode: 'online',
          rank,
          totalRacers: Math.max(2, activeRoom.players.length),
          distanceMeters: Math.round(localCar.distance || activeRoom.trackDistance || 0),
          lapsCompleted: 1,
          coinsCollected: localCar.coins,
          durationSec,
          completedChallenge: true,
        },
        `race_${activeRoom.id}`,
        rank === 1 ? 'racing_podium_1' : undefined
      ).then((res) => {
        setRewardClaimResult({
          xpEarned: res.xpEarned,
          coinsEarned: res.coinsEarned,
          note: res.error,
        });
      });
    }
  }, [activeRoom, gameMode, isAuthenticated, user.uid, uid, claimGamingReward]);

  // Keyboard controls (Arrows / WASD / Space or Shift for Nitro Boost)
  useEffect(() => {
    if (viewMode !== 'game') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        controlsRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        controlsRef.current.right = true;
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        controlsRef.current.up = true;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        controlsRef.current.down = true;
        if (Date.now() - brakeSoundCooldownRef.current > 450) {
          brakeSoundCooldownRef.current = Date.now();
          playRaceBrakeSound();
        }
      } else if (e.key === ' ' || e.key === 'Shift') {
        e.preventDefault();
        controlsRef.current.nitro = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        controlsRef.current.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        controlsRef.current.right = false;
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        controlsRef.current.up = false;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        controlsRef.current.down = false;
      } else if (e.key === ' ' || e.key === 'Shift') {
        controlsRef.current.nitro = false;
      }
    };

    const clearInputs = () => {
      controlsRef.current = { left: false, right: false, up: false, down: false, nitro: false };
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      clearInputs();
    };
  }, [viewMode]);

  const spawnParticles = useCallback((px: number, py: number, color: string, count: number) => {
    const pool = particlesRef.current;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 140;
        pool[i].active = true;
        pool[i].x = px;
        pool[i].y = py;
        pool[i].vx = Math.cos(angle) * spd;
        pool[i].vy = Math.sin(angle) * spd;
        pool[i].life = 0;
        pool[i].maxLife = 0.35 + Math.random() * 0.25;
        pool[i].radius = 2.5 + Math.random() * 3;
        pool[i].color = color;
        spawned++;
      }
    }
  }, []);

  // Main 60fps Canvas loop (with curved segments, checkpoints, laps & AI bots)
  useEffect(() => {
    const isArenaOpen =
      viewMode === 'game' &&
      (gameMode !== 'online' ||
        (gameMode === 'online' && activeRoom && activeRoom.status !== 'waiting'));

    if (!isArenaOpen) {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      return;
    }

    let lastTimestamp = performance.now();

    const drawCarSprite = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      racer: RacerLiveState,
      isLocal: boolean,
      rank: number,
      nowMs: number,
      tiltRad: number,
      isDisconnected: boolean
    ) => {
      const design = CAR_DESIGNS[racer.color] || CAR_DESIGNS.crimson;
      const w = 34;
      const h = 58;
      const isBoosted = racer.boostUntilMs > nowMs;
      const isStunned = racer.stunUntilMs > nowMs;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltRad);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 4, -h / 2 + 6, w, h, 10);
      ctx.fill();

      if (isBoosted || racer.speedMps > 48) {
        const flameLen = isBoosted ? 20 + Math.sin(nowMs * 0.05) * 6 : 8;
        ctx.fillStyle = isBoosted ? '#38bdf8' : '#fb923c';
        ctx.beginPath();
        ctx.moveTo(-9, h / 2 - 2);
        ctx.lineTo(-4, h / 2 + flameLen);
        ctx.lineTo(1, h / 2 - 2);
        ctx.moveTo(1, h / 2 - 2);
        ctx.lineTo(6, h / 2 + flameLen);
        ctx.lineTo(11, h / 2 - 2);
        ctx.fill();
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-w / 2 - 3, -h / 2 + 8, 5, 13);
      ctx.fillRect(w / 2 - 2, -h / 2 + 8, 5, 13);
      ctx.fillRect(-w / 2 - 3, h / 2 - 20, 5, 13);
      ctx.fillRect(w / 2 - 2, h / 2 - 20, 5, 13);

      const bodyGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      bodyGrad.addColorStop(0, design.body);
      bodyGrad.addColorStop(1, design.hood);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 10);
      ctx.fill();

      ctx.fillStyle = design.stripe;
      ctx.fillRect(-3.5, -h / 2 + 2, 7, h - 4);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 5, -h / 2 + 14, w - 10, 12, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 6, h / 2 - 19, w - 12, 8, 3);
      ctx.fill();

      ctx.fillStyle = design.hood;
      ctx.beginPath();
      ctx.roundRect(-w / 2 - 1, h / 2 - 7, w + 2, 6, 2);
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-w / 2 + 4, -h / 2 + 1, 7, 4);
      ctx.fillRect(w / 2 - 11, -h / 2 + 1, 7, 4);

      if (isStunned) {
        ctx.strokeStyle = nowMs % 200 < 100 ? '#f87171' : '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 12);
        ctx.stroke();
      } else if (isLocal) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-w / 2 - 1.5, -h / 2 - 1.5, w + 3, h + 3, 11);
        ctx.stroke();
      }

      ctx.restore();

      const shortName = racer.name.length > 10 ? `${racer.name.slice(0, 9)}…` : racer.name;
      const label = isDisconnected
        ? `${shortName} (Off)`
        : `${formatOrdinalRank(rank)} • ${shortName}`;
      ctx.font = 'bold 10px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = isLocal ? 'rgba(15, 23, 42, 0.88)' : 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, cy - h / 2 - 22, tw, 16, 6);
      ctx.fill();
      ctx.fillStyle = isLocal ? '#fde047' : '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy - h / 2 - 14);
    };

    const tick = (nowPerf: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowPerf - lastTimestamp) / 1000));
      lastTimestamp = nowPerf;
      const nowMs = Date.now();
      const canvas = canvasRef.current;
      const localCar = localCarRef.current;
      const room = activeRoomRef.current;
      const mode = gameModeRef.current;
      const lMeta = localMetaRef.current;

      if (canvas && localCar) {
        const circuitId: RacingCircuitId =
          mode === 'online' ? room?.circuitId || 'coastal' : lMeta?.circuitId || 'coastal';
        const circuitSpec = RACING_CIRCUITS[circuitId] || RACING_CIRCUITS.coastal;
        const seed = mode === 'online' ? room?.trackSeed || 104729 : lMeta?.trackSeed || 104729;
        const totalDist =
          mode === 'online' ? room?.trackDistance || RACE_DISTANCE_METERS : lMeta?.trackDistance || RACE_DISTANCE_METERS;
        const laps = mode === 'online' ? room?.totalLaps || 1 : lMeta?.laps || 1;
        const targetStartMs =
          mode === 'online'
            ? room?.raceStartedAtMs || room?.countdownEndsAtMs || nowMs + 3000
            : lMeta?.raceStartedAtMs || nowMs;

        const msUntilGo = targetStartMs - nowMs;
        let isDrivingActive = false;

        if (mode !== 'online' && lMeta) {
          if (msUntilGo > 0) {
            const sec = Math.ceil(msUntilGo / 1000);
            const label = sec >= 1 ? String(sec) : 'GO!';
            if (lastCountdownBeepRef.current !== label) {
              lastCountdownBeepRef.current = label;
              playRaceCountdownBeep(false);
            }
            setCountdownLabel(label);
          } else if (msUntilGo > -750) {
            if (lastCountdownBeepRef.current !== 'GO!') {
              lastCountdownBeepRef.current = 'GO!';
              playRaceCountdownBeep(true);
            }
            setCountdownLabel('GO!');
            isDrivingActive = !lMeta.completed;
          } else {
            setCountdownLabel('');
            isDrivingActive = !lMeta.completed;
          }
        } else if (room) {
          if (room.status === 'countdown') {
            if (msUntilGo > 0) {
              const sec = Math.ceil(msUntilGo / 1000);
              const label = String(sec);
              if (lastCountdownBeepRef.current !== label) {
                lastCountdownBeepRef.current = label;
                playRaceCountdownBeep(false);
              }
              setCountdownLabel(label);
            } else {
              if (lastCountdownBeepRef.current !== 'GO!') {
                lastCountdownBeepRef.current = 'GO!';
                playRaceCountdownBeep(true);
                activateRacingSession(room.id).catch(() => {});
              }
              setCountdownLabel('GO!');
              isDrivingActive = true;
            }
          } else if (room.status === 'racing') {
            setCountdownLabel(msUntilGo > -700 ? 'GO!' : '');
            isDrivingActive = true;
          } else {
            setCountdownLabel('');
            isDrivingActive = false;
          }
        }

        const camCurveShiftAtCar = getRoadCenterOffset(localCar.distance, circuitId, seed);
        const roadXAtDist = (normX: number, d: number) => {
          const curveDx = getRoadCenterOffset(d, circuitId, seed) - camCurveShiftAtCar;
          return BASE_ROAD_LEFT_PX + curveDx + normX * ROAD_WIDTH_PX;
        };

        // Step local + AI bot simulation
        if (isDrivingActive) {
          const { nextCar, events } = stepCarSimulation({
            car: localCar,
            input: controlsRef.current,
            trackItems: trackItemsRef.current,
            collectedIds: collectedIdsRef.current,
            hitIds: hitIdsRef.current,
            dt,
            nowMs,
            totalDistance: totalDist,
          });
          // Clear one-shot nitro flag after consumption
          controlsRef.current.nitro = false;
          localCarRef.current = nextCar;

          // Update AI bots if playing bot or challenge mode
          if (mode !== 'online' && lMeta && botCarsRef.current.length > 0) {
            botCarsRef.current = botCarsRef.current.map((bot) =>
              stepAiBotRacer({
                bot,
                trackItems: trackItemsRef.current,
                botCollectedIds: botCollectedRef.current[bot.uid] || new Set(),
                botHitIds: botHitRef.current[bot.uid] || new Set(),
                difficulty: lMeta.difficulty,
                dt,
                nowMs,
                totalDistance: totalDist,
              })
            );
          }

          // Checkpoints
          for (const cp of checkpointsRef.current) {
            if (nextCar.distance >= cp && !passedCheckpointsRef.current.has(cp)) {
              passedCheckpointsRef.current.add(cp);
              playRaceCheckpointSound();
              nextCar.nitroCharge = Math.min(100, (nextCar.nitroCharge ?? 0) + 18);
              setCheckpointBanner(`Checkpoint ${passedCheckpointsRef.current.size}/${checkpointsRef.current.length} (+18% Nitro!)`);
              window.setTimeout(() => setCheckpointBanner(null), 1700);
            }
          }

          const carPxX = roadXAtDist(nextCar.x, nextCar.distance);
          if (events.collectedCoin) {
            playRaceCoinSound();
            spawnParticles(carPxX, PLAYER_CAR_SCREEN_Y - 10, '#facc15', 10);
          }
          if (events.collectedTurbo || events.triggeredNitro) {
            playRaceTurboSound();
            spawnParticles(carPxX, PLAYER_CAR_SCREEN_Y, '#38bdf8', 20);
          }
          if (events.hitObstacle) {
            playRaceCrashSound();
            spawnParticles(carPxX, PLAYER_CAR_SCREEN_Y - 10, '#f87171', 16);
          }

          // Continuous realistic sports-car engine hum synced to speed + nitro + silencer
          updateRacingEngineAudio({
            speedNormalized: nextCar.speedMps / 72,
            nitroActive: nextCar.boostUntilMs > nowMs,
            silencerEnabled: silencerRef.current,
            muted: soundMutedRef.current,
          });

          if (events.justFinished && !finishTriggeredRef.current) {
            finishTriggeredRef.current = true;
            stopRacingEngineAudio();
            if (mode !== 'online' && lMeta) {
              const allRacers = [nextCar, ...botCarsRef.current];
              const finalStandings = computeRaceStandings(allRacers);
              const myRank = Math.max(1, finalStandings.findIndex((r) => r.uid === nextCar.uid) + 1);
              const finishDurationSec = Math.max(
                4,
                Math.round(((nextCar.finishedAtMs || nowMs) - lMeta.raceStartedAtMs) / 1000)
              );

              let challengePassed = true;
              if (lMeta.mode === 'challenge' && lMeta.challengeLevel) {
                const c = lMeta.challengeLevel;
                challengePassed =
                  finishDurationSec <= c.targetMaxSeconds &&
                  (!c.requireFirstPlace || myRank === 1) &&
                  (c.targetMaxHits === undefined || nextCar.hits <= c.targetMaxHits);
              } else if (lMeta.mode === 'time_trial') {
                challengePassed = finishDurationSec <= lMeta.timeTrialTargetSec;
              }

              playRaceFinishSound(myRank === 1 && challengePassed);
              setLocalRaceMeta((prev) =>
                prev
                  ? {
                      ...prev,
                      completed: true,
                      finishDurationSec,
                      challengePassed,
                    }
                  : prev
              );

              // Server-verified Coins & XP claim
              const nonce = `local_race_${lMeta.trackSeed}_${lMeta.raceStartedAtMs}`;
              if (rewardClaimedKeyRef.current !== nonce) {
                rewardClaimedKeyRef.current = nonce;
                void claimGamingReward(
                  {
                    game: 'racing',
                    mode: lMeta.mode,
                    rank: myRank,
                    totalRacers: allRacers.length,
                    distanceMeters: Math.round(nextCar.distance || lMeta.trackDistance || 0),
                    lapsCompleted: lMeta.laps || 1,
                    coinsCollected: nextCar.coins,
                    durationSec: finishDurationSec,
                    completedChallenge: challengePassed,
                  },
                  nonce,
                  myRank === 1 ? 'racing_podium_1' : undefined
                ).then((res) => {
                  setRewardClaimResult({
                    xpEarned: res.xpEarned,
                    coinsEarned: res.coinsEarned,
                    note: res.error,
                  });
                });
              }
            } else if (room) {
              upsertRacerTelemetry(room.id, room.participantUids, nextCar).catch(() => {});
              const others = Object.values(remoteRacersRef.current).filter(
                (r) => r.uid !== nextCar.uid
              );
              const standingsAfter = computeRaceStandings([nextCar, ...others]);
              const winner = standingsAfter[0];
              playRaceFinishSound(winner.uid === nextCar.uid);
              if (!room.winnerUid) {
                completeRacingRoom(room.id, winner.uid, winner.name).catch(() => {});
              }
            }
          }

          if (mode === 'online' && room && nowMs - lastSyncSentMsRef.current >= 150) {
            lastSyncSentMsRef.current = nowMs;
            upsertRacerTelemetry(room.id, room.participantUids, nextCar).catch(() => {});
          }
        } else {
          stopRacingEngineAudio();
        }

        const currentCar = localCarRef.current!;

        const combinedRacers: RacerLiveState[] = [currentCar];
        if (mode !== 'online') {
          combinedRacers.push(...botCarsRef.current);
        } else if (room) {
          room.players.forEach((p) => {
            if (p.uid === currentCar.uid) return;
            const remote = remoteRacersRef.current[p.uid];
            if (!remote) {
              combinedRacers.push(createInitialRacerState(p, nowMs));
              return;
            }
            const prevSmooth = smoothedRemoteRef.current[p.uid] || {
              x: remote.x,
              distance: remote.distance,
              speedMps: remote.speedMps,
            };
            const lerpFactor = Math.min(1, dt * 10);
            const projDist =
              remote.finishedAtMs === null && room.status === 'racing'
                ? remote.distance + remote.speedMps * Math.min(0.25, Math.max(0, (nowMs - remote.lastHeartbeatMs) / 1000))
                : remote.distance;
            const nextX = prevSmooth.x + (remote.x - prevSmooth.x) * lerpFactor;
            const nextDist = prevSmooth.distance + (Math.min(totalDist, projDist) - prevSmooth.distance) * lerpFactor;
            smoothedRemoteRef.current[p.uid] = {
              x: nextX,
              distance: nextDist,
              speedMps: remote.speedMps,
            };
            combinedRacers.push({
              ...remote,
              x: nextX,
              distance: nextDist,
            });
          });
        }

        const standings = computeRaceStandings(combinedRacers);
        const myRankIndex = standings.findIndex((r) => r.uid === currentCar.uid);
        const myRank = myRankIndex >= 0 ? myRankIndex + 1 : 1;
        const lapInfo = computeLapProgress(currentCar.distance, totalDist, laps);

        if (nowMs - lastHudSyncMsRef.current >= 90) {
          lastHudSyncMsRef.current = nowMs;
          setHudState({
            speedKmh: mpsToKmh(currentCar.speedMps),
            distance: Math.round(currentCar.distance),
            coins: currentCar.coins,
            hits: currentCar.hits,
            rank: myRank,
            totalRacers: standings.length,
            boosted: currentCar.boostUntilMs > nowMs,
            stunned: currentCar.stunUntilMs > nowMs,
            nitroCharge: Math.round(currentCar.nitroCharge ?? 100),
            currentLap: lapInfo.currentLap,
            totalLaps: lapInfo.totalLaps,
            elapsedSec: msUntilGo < 0 ? Math.max(0, Math.round(-msUntilGo / 1000)) : 0,
          });
        }

        // ---- RENDER CURVED 2D TOP-VIEW TRACK ----
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.round(LOGICAL_WIDTH * dpr);
          const targetH = Math.round(LOGICAL_HEIGHT * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          const camDist = currentCar.distance;

          // 1. Background shoulder fill
          ctx.fillStyle = circuitSpec.shoulderColor;
          ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

          // 2. Slice-by-slice curved road + shoulders + curbs + dashed lanes
          const sliceCount = 26;
          const sliceH = LOGICAL_HEIGHT / sliceCount;
          for (let s = 0; s < sliceCount; s++) {
            const yTop = s * sliceH;
            const yMid = yTop + sliceH * 0.5;
            const dMid = camDist + (PLAYER_CAR_SCREEN_Y - yMid) / PIXELS_PER_METER;
            const curveShift = getRoadCenterOffset(dMid, circuitId, seed) - camCurveShiftAtCar;
            const roadLeft = BASE_ROAD_LEFT_PX + curveShift;
            const bandIdx = Math.floor(dMid / 8);

            // Alternating shoulder texture
            if (bandIdx % 2 === 0) {
              ctx.fillStyle = circuitSpec.shoulderAltColor;
              ctx.fillRect(0, yTop, LOGICAL_WIDTH, sliceH + 1);
            }

            // Roadway asphalt polygon strip
            ctx.fillStyle = circuitSpec.roadTint;
            ctx.fillRect(roadLeft, yTop, ROAD_WIDTH_PX, sliceH + 1);

            // Curbs
            ctx.fillStyle = bandIdx % 2 === 0 ? circuitSpec.curbPrimary : circuitSpec.curbSecondary;
            ctx.fillRect(roadLeft - 11, yTop, 11, sliceH + 1);
            ctx.fillRect(roadLeft + ROAD_WIDTH_PX, yTop, 11, sliceH + 1);

            // Side white lines
            ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
            ctx.fillRect(roadLeft + 3, yTop, 3, sliceH + 1);
            ctx.fillRect(roadLeft + ROAD_WIDTH_PX - 6, yTop, 3, sliceH + 1);

            // Dashed 4-lane dividers
            const dashPeriod = Math.floor(dMid / 6);
            if (dashPeriod % 2 === 0) {
              ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
              const laneW = ROAD_WIDTH_PX / 4;
              for (let l = 1; l < 4; l++) {
                ctx.fillRect(roadLeft + l * laneW - 1.8, yTop, 3.6, sliceH * 0.72);
              }
            }

            // Roadside trees / neon pylons every 28m
            const treeBand = Math.floor(dMid / 28);
            const prevTreeBand = Math.floor((dMid - sliceH / PIXELS_PER_METER) / 28);
            if (treeBand !== prevTreeBand && dMid > 20) {
              ctx.fillStyle = circuitId === 'speedway' ? '#06b6d4' : '#064e3b';
              ctx.beginPath();
              ctx.arc(Math.max(16, roadLeft - 36), yMid, 12, 0, Math.PI * 2);
              ctx.arc(Math.min(LOGICAL_WIDTH - 16, roadLeft + ROAD_WIDTH_PX + 36), yMid, 12, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 3. Checkpoints & Lap Banners
          checkpointsRef.current.forEach((cpDist, idx) => {
            const yCp = PLAYER_CAR_SCREEN_Y - (cpDist - camDist) * PIXELS_PER_METER;
            if (yCp < -30 || yCp > LOGICAL_HEIGHT + 30) return;
            const leftEdge = roadXAtDist(0, cpDist);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
            ctx.fillRect(leftEdge + 4, yCp - 3, ROAD_WIDTH_PX - 8, 6);
            ctx.font = 'bold 10px Inter, sans-serif';
            ctx.fillStyle = '#38bdf8';
            ctx.textAlign = 'left';
            ctx.fillText(`CP ${idx + 1} (${cpDist}m)`, leftEdge + 12, yCp - 8);
          });

          // 4. Finish Line Checkered Strip
          const finishY = PLAYER_CAR_SCREEN_Y - (totalDist - camDist) * PIXELS_PER_METER;
          if (finishY > -50 && finishY < LOGICAL_HEIGHT + 40) {
            const leftEdge = roadXAtDist(0, totalDist);
            const cols = 16;
            const cellSize = ROAD_WIDTH_PX / cols;
            for (let row = 0; row < 2; row++) {
              for (let col = 0; col < cols; col++) {
                ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#0f172a';
                ctx.fillRect(
                  leftEdge + col * cellSize,
                  finishY - cellSize * 2 + row * cellSize,
                  cellSize,
                  cellSize
                );
              }
            }
            ctx.font = '900 12px Inter, sans-serif';
            ctx.fillStyle = '#fde047';
            ctx.textAlign = 'center';
            ctx.fillText('FINISH', leftEdge + ROAD_WIDTH_PX / 2, finishY - cellSize * 2 - 8);
          }

          // 5. Render Track Items aligned onto the curved road
          const minVisDist = camDist - VIEW_METERS_BEHIND - 4;
          const maxVisDist = camDist + VIEW_METERS_AHEAD + 4;
          const items = trackItemsRef.current;
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.distance < minVisDist || item.distance > maxVisDist) continue;
            if (!item.isObstacle && collectedIdsRef.current.has(item.id)) continue;

            const ix = roadXAtDist(item.x, item.distance);
            const iy = PLAYER_CAR_SCREEN_Y - (item.distance - camDist) * PIXELS_PER_METER;

            if (item.kind === 'gold_coin') {
              const pulse = 1 + Math.sin(nowMs * 0.008 + i) * 0.1;
              ctx.save();
              ctx.translate(ix, iy);
              ctx.scale(pulse, pulse);
              ctx.fillStyle = '#facc15';
              ctx.beginPath();
              ctx.arc(0, 0, 11, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ca8a04';
              ctx.lineWidth = 2.5;
              ctx.stroke();
              ctx.fillStyle = '#fef9c3';
              ctx.font = '900 11px Inter, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('$', 0, 0.5);
              ctx.restore();
            } else if (item.kind === 'nitro_star') {
              const pulse = 1 + Math.sin(nowMs * 0.012 + i) * 0.14;
              ctx.save();
              ctx.translate(ix, iy);
              ctx.scale(pulse, pulse);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
              ctx.beginPath();
              ctx.arc(0, 0, 18, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#06b6d4';
              ctx.beginPath();
              ctx.arc(0, 0, 12, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#e0f2fe';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.fillStyle = '#ffffff';
              ctx.font = '900 11px Inter, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('⚡', 0, 0.5);
              ctx.restore();
            } else if (item.kind === 'traffic_cone') {
              ctx.save();
              ctx.translate(ix, iy);
              ctx.fillStyle = '#ea580c';
              ctx.beginPath();
              ctx.roundRect(-13, -13, 26, 26, 5);
              ctx.fill();
              ctx.fillStyle = '#f97316';
              ctx.beginPath();
              ctx.arc(0, 0, 9, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            } else if (item.kind === 'oil_slick') {
              ctx.save();
              ctx.translate(ix, iy);
              ctx.fillStyle = '#020617';
              ctx.beginPath();
              ctx.ellipse(0, 0, 22, 13, 0.25, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
              ctx.beginPath();
              ctx.ellipse(-6, -3, 8, 4, 0.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            } else if (item.kind === 'road_barrier') {
              ctx.save();
              ctx.translate(ix, iy);
              ctx.fillStyle = '#dc2626';
              ctx.beginPath();
              ctx.roundRect(-24, -8, 48, 16, 4);
              ctx.fill();
              ctx.fillStyle = '#f8fafc';
              ctx.fillRect(-16, -8, 9, 16);
              ctx.fillRect(6, -8, 9, 16);
              ctx.restore();
            }
          }

          // 6. Draw all racers aligned to the curved road
          const sortedForDraw = [...combinedRacers].sort((a, b) =>
            a.uid === currentCar.uid ? 1 : b.uid === currentCar.uid ? -1 : a.distance - b.distance
          );
          sortedForDraw.forEach((racer) => {
            const ry = PLAYER_CAR_SCREEN_Y - (racer.distance - camDist) * PIXELS_PER_METER;
            if (ry < -80 || ry > LOGICAL_HEIGHT + 80) return;
            const rx = roadXAtDist(racer.x, racer.distance);
            const rankIdx = standings.findIndex((s) => s.uid === racer.uid);
            const rank = rankIdx >= 0 ? rankIdx + 1 : 1;
            const isLocal = racer.uid === currentCar.uid;
            const curveSlope =
              (getRoadCenterOffset(racer.distance + 8, circuitId, seed) -
                getRoadCenterOffset(racer.distance - 2, circuitId, seed)) *
              0.012;
            const tilt = isLocal
              ? ((controlsRef.current.right ? 1 : 0) - (controlsRef.current.left ? 1 : 0)) * 0.12 + curveSlope
              : curveSlope;
            const isDisconnected =
              !isLocal && mode === 'online' && nowMs - racer.lastHeartbeatMs > 9000;
            drawCarSprite(ctx, rx, ry, racer, isLocal, rank, nowMs, tilt, isDisconnected);
          });

          // 7. Particles
          const pool = particlesRef.current;
          for (let i = 0; i < pool.length; i++) {
            const p = pool[i];
            if (!p.active) continue;
            p.life += dt;
            if (p.life >= p.maxLife) {
              p.active = false;
              continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [viewMode, gameMode, activeRoom?.status, localRaceMeta?.trackSeed, localRaceMeta?.completed, spawnParticles, claimGamingReward, uid]);

  const selectablePeers: ChatDirectoryUser[] = useMemo(() => {
    const map = new Map<string, ChatDirectoryUser>();
    [...acceptedFriends, ...directoryUsers].forEach((u) => {
      if (u.uid && u.uid !== uid) map.set(u.uid, u);
    });
    const list = Array.from(map.values());
    const q = friendSearch.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.inviteCode || '').toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [acceptedFriends, directoryUsers, friendSearch, uid]);

  const handleToggleAudioMute = () => {
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    setGameAudioMuted(nextMuted);
    if (nextMuted) {
      stopRacingMusic();
      stopRacingEngineAudio();
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const applied = setGameAudioVolume(nextVol);
    setAudioVolume(applied);
    if (applied > 0.01 && soundMuted) {
      setSoundMuted(false);
      setGameAudioMuted(false);
    }
  };

  const handleToggleSilencer = () => {
    const next = !silencerEnabled;
    setSilencerEnabled(next);
    setRacingSilencerEnabled(next);
  };

  const handleToggleMusic = () => {
    const nextMusic = !musicEnabled;
    setMusicEnabled(nextMusic);
    setRacingMusicEnabled(nextMusic);
    if (!nextMusic) {
      stopRacingMusic();
    }
  };

  const launchLocalRace = (mode: Exclude<RacingPlayMode, 'online'>, challengeOverride?: RacingChallengeLevel) => {
    setLobbyError(null);
    setLobbyStatus(null);
    const challenge =
      mode === 'challenge'
        ? challengeOverride ||
          RACING_CHALLENGE_LEVELS.find((c) => c.id === selectedChallengeId) ||
          RACING_CHALLENGE_LEVELS[0]
        : undefined;

    const circuitId = challenge ? challenge.circuitId : selectedCircuit;
    const circuitSpec = RACING_CIRCUITS[circuitId];
    const difficulty = challenge ? challenge.difficulty : selectedDifficulty;
    const laps = challenge ? challenge.laps : selectedLaps;
    const totalDist = circuitSpec.lapDistanceMeters * laps;

    const botsToSpawn =
      mode === 'solo' || mode === 'time_trial'
        ? 0
        : challenge
        ? challenge.botCount
        : botCount;

    const availableColors = CAR_COLOR_ORDER.filter((c) => c !== preferredColor);
    const botMetas: RacingPlayerMeta[] = Array.from({ length: botsToSpawn }).map((_, idx) => ({
      uid: `bot_${idx + 1}`,
      name: BOT_NAMES[idx % BOT_NAMES.length],
      avatar: '',
      color: availableColors[idx % availableColors.length],
      seat: ((idx + 1) % 4) as 0 | 1 | 2 | 3,
      isReady: true,
      joinedAtMs: Date.now(),
      isBot: true,
    }));

    setActiveRoom(null);
    setGameMode(mode);
    setLocalRaceMeta({
      mode,
      circuitId,
      difficulty,
      laps,
      trackSeed: Math.floor(100000 + Math.random() * 899999),
      trackDistance: totalDist,
      raceStartedAtMs: Date.now() + 2600,
      completed: false,
      finishDurationSec: 0,
      challengeLevel: challenge,
      botMetas,
      timeTrialTargetSec: Math.round(totalDist / 48),
    });
    setViewMode('game');
  };

  const handleCreateRoom = async (invitedPeer?: ChatDirectoryUser) => {
    if (!isAuthenticated || !user.uid) {
      setLobbyError('Please sign in first to create a multiplayer race room.');
      return;
    }
    setLobbyError(null);
    setLobbyStatus(null);
    setCreatingRoom(true);
    try {
      const room = await createRacingRoom({
        host: {
          uid: user.uid,
          name: user.name,
          avatar: user.avatar || '',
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
        maxPlayers,
        preferredColor,
        circuitId: selectedCircuit,
        totalLaps: selectedLaps,
      });
      setActiveRoom(room);
      setGameMode('online');
      setViewMode('game');
      setLobbyStatus(
        invitedPeer
          ? `Race invitation sent to ${invitedPeer.name}! Room Code: ${room.roomCode}`
          : `Room ${room.roomCode} created! Share this code or invite friends.`
      );
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to create race room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !user.uid) {
      setLobbyError('Please sign in first to join a race room.');
      return;
    }
    const clean = roomCodeInput.trim().toUpperCase();
    if (!clean) {
      setLobbyError('Enter a valid 6-character room code.');
      return;
    }
    setLobbyError(null);
    setLobbyStatus(null);
    setJoiningRoom(true);
    try {
      const found = await findRacingRoomByCode(clean);
      if (!found) {
        setLobbyError(`No race room found with code "${clean}".`);
        return;
      }
      const joined = await joinRacingRoom(found, {
        uid: user.uid,
        name: user.name,
        avatar: user.avatar || '',
        avatarKey: userAvatarKey,
      });
      setActiveRoom(joined);
      setGameMode('online');
      setViewMode('game');
      setRoomCodeInput('');
    } catch (err: any) {
      setLobbyError(err?.message || 'Failed to join race room.');
    } finally {
      setJoiningRoom(false);
    }
  };

  const handleRespondInvite = async (room: RacingRoom, accept: boolean) => {
    if (!isAuthenticated || !user.uid) return;
    setLobbyError(null);
    try {
      const joined = await respondToRacingInvite(
        room,
        {
          uid: user.uid,
          name: user.name,
          avatar: user.avatar || '',
          avatarKey: userAvatarKey,
        },
        accept
      );
      if (accept && joined) {
        setActiveRoom(joined);
        setGameMode('online');
        setViewMode('game');
      } else {
        setLobbyStatus(`Declined race challenge from ${room.hostName}.`);
      }
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to respond to race invite.');
    }
  };

  const handleInviteFriendIntoWaitingRoom = async (peer: ChatDirectoryUser) => {
    if (!activeRoom || !isAuthenticated || !user.uid) return;
    setLobbyError(null);
    try {
      await invitePeerToRacingRoom({
        room: activeRoom,
        host: { uid: user.uid, name: user.name, avatar: user.avatar || '' },
        peer: { uid: peer.uid, name: peer.name },
      });
      setLobbyStatus(`Invited ${peer.name} to Room ${activeRoom.roomCode}!`);
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to invite player.');
    }
  };

  const handleLeaveRoom = async () => {
    stopRacingMusic();
    stopRacingEngineAudio();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LAST_ROOM_STORAGE_KEY);
    }
    if (gameMode === 'online' && activeRoom && activeRoom.status === 'waiting') {
      await leaveRacingWaitingRoom(activeRoom.id, uid).catch(() => {});
    }
    setActiveRoom(null);
    setLocalRaceMeta(null);
    setRemoteRacersMap({});
    setViewMode('lobby');
    setLobbyError(null);
  };

  const handleRematch = async () => {
    if (gameMode !== 'online' && localRaceMeta) {
      launchLocalRace(localRaceMeta.mode, localRaceMeta.challengeLevel);
      return;
    }
    if (!activeRoom || !isAuthenticated || !user.uid) return;
    setRematchBusy(true);
    try {
      const nextRoom = await createRematchRacingRoom(activeRoom, {
        uid: user.uid,
        name: user.name,
        avatar: user.avatar || '',
        avatarKey: userAvatarKey,
      });
      setActiveRoom(nextRoom);
      setRemoteRacersMap({});
    } catch (err: any) {
      setLobbyError(err?.message || 'Unable to start rematch room.');
    } finally {
      setRematchBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !reportTargetUid || !user.uid) return;
    const targetPlayer = activeRoom.players.find((p) => p.uid === reportTargetUid);
    if (!targetPlayer) return;
    setReportSubmitting(true);
    try {
      await submitGameBehaviorReport({
        gameType: 'racing',
        roomId: activeRoom.id,
        roomCode: activeRoom.roomCode,
        reporterUid: user.uid,
        reporterName: user.name,
        reportedUid: targetPlayer.uid,
        reportedName: targetPlayer.name,
        reason: reportReason,
      });
      setReportNotice(`Submitted fair-play report regarding ${targetPlayer.name}.`);
      setReportModalOpen(false);
    } catch {
      setReportNotice('Failed to submit report. Please try again.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const currentStandings = useMemo(() => {
    if (gameMode !== 'online') {
      const list = localCarRef.current ? [localCarRef.current, ...botCarsRef.current] : [];
      return computeRaceStandings(list);
    }
    if (!activeRoom) return [];
    const list: RacerLiveState[] = activeRoom.players.map((p) => {
      if (p.uid === uid && localCarRef.current) return localCarRef.current;
      return remoteRacersMap[p.uid] || createInitialRacerState(p);
    });
    return computeRaceStandings(list);
  }, [gameMode, activeRoom, remoteRacersMap, uid, hudState.distance, hudState.coins]);

  const savedRoomId =
    typeof window !== 'undefined' ? window.localStorage.getItem(LAST_ROOM_STORAGE_KEY) : null;
  const savedReconnectRoom = savedRoomId
    ? myRooms.find((r) => r.id === savedIdCheck(savedRoomId) && r.status !== 'completed')
    : undefined;

  function savedIdCheck(id: string) {
    return id;
  }

  const isHost = Boolean(activeRoom && activeRoom.hostUid === uid);
  const myPlayerMeta = activeRoom?.players.find((p) => p.uid === uid);
  const allNonHostReady = Boolean(
    activeRoom &&
      activeRoom.players.length >= 2 &&
      activeRoom.players.every((p) => p.uid === activeRoom.hostUid || p.isReady)
  );
  const otherOnlinePlayers = activeRoom?.players.filter((p) => p.uid !== uid) || [];

  const setControl = (key: keyof RaceControlInput, pressed: boolean) => {
    controlsRef.current[key] = pressed;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[96vh]">
        {/* Top Modal Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-rose-600 via-orange-600 to-amber-500 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Flag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
                2D Circuit Car Racing
              </h2>
              <p className="text-[11px] text-amber-100 truncate">
                {viewMode === 'lobby'
                  ? 'Solo, AI Bots, Challenge Mode, Time Trial & 2–4 Player Online Circuits'
                  : gameMode !== 'online'
                    ? `${RACING_CIRCUITS[activeCircuitId].name} • ${activeLaps} Lap${activeLaps > 1 ? 's' : ''} (${activeDistance}m)`
                    : `Room ${activeRoom?.roomCode || ''} • ${activeRoom?.players.length || 0}/${activeRoom?.maxPlayers || 4} Drivers`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <label className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/15 text-[11px] font-bold">
              <span>Vol</span>
              <input
                type="range"
                data-testid="racing-volume-slider"
                aria-label="Racing volume"
                min={0}
                max={100}
                value={soundMuted ? 0 : Math.round(audioVolume * 100)}
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                className="w-16 accent-white cursor-pointer"
              />
            </label>
            <button
              type="button"
              data-testid="racing-silencer-toggle"
              onClick={handleToggleSilencer}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                silencerEnabled ? 'bg-slate-900/50 text-emerald-200' : 'bg-white/15 text-white'
              }`}
            >
              {silencerEnabled ? 'Silencer: ON' : 'Exhaust: Sport'}
            </button>
            <button
              type="button"
              onClick={handleToggleAudioMute}
              title={soundMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
              aria-label={soundMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
            >
              {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleToggleMusic}
              title={musicEnabled ? 'Disable Background Music' : 'Enable Background Music'}
              className={`px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                musicEnabled && !soundMuted ? 'bg-white/25' : 'bg-white/10 opacity-75'
              }`}
              aria-label="Toggle Background Music"
            >
              <Music className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{musicEnabled && !soundMuted ? 'Music On' : 'Music Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopRacingMusic();
                stopRacingEngineAudio();
                onClose();
              }}
              data-testid="close-racing-modal-btn"
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
              aria-label="Close Racing Modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {lobbyError && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
              <span>{lobbyError}</span>
              <button type="button" onClick={() => setLobbyError(null)} className="text-rose-500 font-bold cursor-pointer">✕</button>
            </div>
          )}

          {lobbyStatus && (
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2">
              <span>{lobbyStatus}</span>
              <button type="button" onClick={() => setLobbyStatus(null)} className="text-emerald-500 font-bold cursor-pointer">✕</button>
            </div>
          )}

          {/* ==================== LOBBY VIEW ==================== */}
          {viewMode === 'lobby' && (
            <div className="space-y-5">
              {savedReconnectRoom && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Active Race Session Found (Room {savedReconnectRoom.roomCode})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoom(savedReconnectRoom);
                      setGameMode('online');
                      setViewMode('game');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Reconnect Race
                  </button>
                </div>
              )}

              {incomingInvites.length > 0 && (
                <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-700/50 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                    <BellRing className="w-4 h-4 animate-bounce" />
                    <span>Incoming Friend Race Invitations ({incomingInvites.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {incomingInvites.map((inv) => (
                      <div key={inv.id} className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{inv.hostName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Room {inv.roomCode} • {inv.players.length}/{inv.maxPlayers} Drivers
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => handleRespondInvite(inv, true)} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer">Join</button>
                          <button type="button" onClick={() => handleRespondInvite(inv, false)} className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer">Decline</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Circuit, Difficulty & Paint Selector */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="space-y-2 lg:col-span-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Select Curved Track Circuit
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(Object.keys(RACING_CIRCUITS) as RacingCircuitId[]).map((cid) => {
                        const c = RACING_CIRCUITS[cid];
                        return (
                          <button
                            key={cid}
                            type="button"
                            data-testid={`racing-circuit-${cid}`}
                            onClick={() => setSelectedCircuit(cid)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              selectedCircuit === cid
                                ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <p className="text-xs font-extrabold">{c.name}</p>
                            <p className={`text-[10px] mt-0.5 ${selectedCircuit === cid ? 'text-rose-100' : 'text-slate-500 dark:text-slate-400'}`}>
                              {c.lapDistanceMeters}m/Lap • {c.tagline}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Difficulty &amp; Laps
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['easy', 'medium', 'hard'] as RacingDifficulty[]).map((diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => setSelectedDifficulty(diff)}
                          className={`py-2 rounded-xl text-xs font-bold capitalize border cursor-pointer ${
                            selectedDifficulty === diff
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {diff}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([1, 2] as const).map((lap) => (
                        <button
                          key={lap}
                          type="button"
                          onClick={() => setSelectedLaps(lap)}
                          className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            selectedLaps === lap
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {lap} Lap{lap > 1 ? 's' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Car Paint:</span>
                  <div className="flex flex-wrap gap-2">
                    {CAR_COLOR_ORDER.map((cId) => {
                      const preset = CAR_DESIGNS[cId];
                      return (
                        <button
                          key={cId}
                          type="button"
                          onClick={() => setPreferredColor(cId)}
                          className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold cursor-pointer ${
                            preferredColor === cId
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span className="w-3.5 h-3.5 rounded-full border border-white/60" style={{ backgroundColor: preset.body }} />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 4 Arcade / Offline / Bot Launch Modes + Multiplayer */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Play With Bot */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-600 to-orange-600 text-white space-y-3 shadow-md flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Bot className="w-5 h-5" />
                      <div className="flex gap-1">
                        {([1, 2, 3] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setBotCount(cnt)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer ${
                              botCount === cnt ? 'bg-white text-rose-700' : 'bg-white/20 text-white'
                            }`}
                          >
                            {cnt} Bot{cnt > 1 ? 's' : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                    <h3 className="text-sm font-black">Play With Bots</h3>
                    <p className="text-[11px] text-rose-100">
                      Race smart AI drivers around curves &amp; traffic barriers.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="racing-start-bot-btn"
                    onClick={() => launchLocalRace('bot')}
                    className="w-full py-2.5 rounded-xl bg-white text-rose-700 hover:bg-rose-50 text-xs font-black cursor-pointer"
                  >
                    Start Bot Race
                  </button>
                </div>

                {/* Solo Racing */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white space-y-3 shadow-md flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <Gauge className="w-5 h-5 text-amber-300" />
                    <h3 className="text-sm font-black">Solo Circuit Run</h3>
                    <p className="text-[11px] text-emerald-100">
                      Master curved corners, collect coins, &amp; charge Nitro freely.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="solo-practice-race-btn"
                    onClick={() => launchLocalRace('solo')}
                    className="w-full py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-black cursor-pointer"
                  >
                    Start Solo Race
                  </button>
                </div>

                {/* Time Trial */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-600 to-blue-700 text-white space-y-3 shadow-md flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <Timer className="w-5 h-5 text-cyan-200" />
                    <h3 className="text-sm font-black">Time Trial</h3>
                    <p className="text-[11px] text-cyan-100">
                      Beat the par clock on {RACING_CIRCUITS[selectedCircuit].name} with zero traffic jams.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="racing-time-trial-btn"
                    onClick={() => launchLocalRace('time_trial')}
                    className="w-full py-2.5 rounded-xl bg-white text-cyan-800 hover:bg-cyan-50 text-xs font-black cursor-pointer"
                  >
                    Start Time Trial
                  </button>
                </div>

                {/* Challenge Mode */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white space-y-2.5 shadow-md flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <Trophy className="w-5 h-5 text-amber-300" />
                    <h3 className="text-sm font-black">Challenge Mode</h3>
                    <select
                      value={selectedChallengeId}
                      onChange={(e) => setSelectedChallengeId(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg bg-slate-950/50 border border-white/20 text-[11px] font-bold text-white outline-none"
                    >
                      {RACING_CHALLENGE_LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.title}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-indigo-100 leading-snug">
                      {RACING_CHALLENGE_LEVELS.find((c) => c.id === selectedChallengeId)?.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="racing-challenge-btn"
                    onClick={() => launchLocalRace('challenge')}
                    className="w-full py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-black cursor-pointer"
                  >
                    Accept Challenge
                  </button>
                </div>
              </div>

              {/* Online Multiplayer + Join by Code */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-5 h-5 text-rose-500" />
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        Online Multiplayer (2–4 Friends)
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([2, 3, 4] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setMaxPlayers(cnt)}
                        className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                          maxPlayers === cnt
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {cnt} Players
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-testid="create-racing-room-btn"
                    disabled={creatingRoom}
                    onClick={() => handleCreateRoom()}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 hover:opacity-95 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>{creatingRoom ? 'Creating Room...' : 'Create Online Race Room'}</span>
                  </button>
                </div>

                <form
                  onSubmit={handleJoinByCode}
                  className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 flex flex-col justify-between"
                >
                  <div className="flex items-center gap-2">
                    <LogIn className="w-5 h-5 text-indigo-500" />
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      Join Friend via Room Code
                    </h3>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      data-testid="racing-code-input"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter 6-char code (e.g. A7K9P2)"
                      maxLength={12}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold uppercase text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      data-testid="join-racing-code-btn"
                      disabled={joiningRoom}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {joiningRoom ? 'Joining...' : 'Join'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Finish races while signed in to earn server-verified Coins &amp; XP!
                  </p>
                </form>
              </div>

              {/* Invite Friends Directly */}
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-rose-500" />
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      Invite Friends Directly
                    </h3>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      placeholder="Search friend name or code..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {!isAuthenticated ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sign in to challenge friends in your NEXORA network. Offline Solo, Bot, Challenge, and Time Trial modes work anytime!
                  </p>
                ) : selectablePeers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No matching friends found yet. Share a room code so anyone can join!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-44 overflow-y-auto pr-1">
                    {selectablePeers.map((peer) => (
                      <div key={peer.uid} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <DynamicUserAvatar alt={peer.name} src={peer.photoURL} avatarKey={peer.avatarKey} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{peer.name}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">{peer.online ? '● Online' : 'Offline'}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={creatingRoom}
                          onClick={() => handleCreateRoom(peer)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          Invite
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {matchHistory.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    <span>Recent Multiplayer Races</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchHistory.slice(0, 4).map((m) => (
                      <div key={m.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-slate-100 truncate">Winner: {m.winnerName}</p>
                          <p className="text-[11px] text-slate-500 truncate">{m.playerNames.join(', ')}</p>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">{m.trackDistance}m</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== ONLINE WAITING LOBBY ==================== */}
          {viewMode === 'game' && gameMode === 'online' && activeRoom?.status === 'waiting' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-indigo-300 font-bold">
                    Multiplayer Waiting Grid ({activeRoom.players.length}/{activeRoom.maxPlayers})
                  </p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-2xl font-mono font-black tracking-widest text-amber-300">{activeRoom.roomCode}</span>
                    <button type="button" onClick={() => handleCopyCode(activeRoom.roomCode)} className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isHost && myPlayerMeta && (
                    <button
                      type="button"
                      onClick={() => toggleRacingPlayerReady(activeRoom.id, uid, !myPlayerMeta.isReady)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                        myPlayerMeta.isReady ? 'bg-emerald-500 hover:bg-emerald-400 text-white' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{myPlayerMeta.isReady ? 'Ready!' : 'Mark Ready'}</span>
                    </button>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      disabled={!allNonHostReady}
                      onClick={() => startRacingCountdown(activeRoom.id)}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 disabled:opacity-45 text-white text-xs font-black flex items-center gap-2 shadow-lg cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                      <span>
                        {activeRoom.players.length < 2
                          ? 'Waiting for 2nd Player...'
                          : !allNonHostReady
                            ? 'Waiting for Players Ready...'
                            : 'Start Race Countdown'}
                      </span>
                    </button>
                  )}

                  <button type="button" onClick={handleLeaveRoom} className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-rose-600/80 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isHost ? 'Cancel Room' : 'Leave Room'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from({ length: activeRoom.maxPlayers }).map((_, idx) => {
                  const player = activeRoom.players[idx];
                  if (!player) {
                    return (
                      <div key={`empty_${idx}`} className="p-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400 font-semibold">
                        Lane #{idx + 1} — Waiting for Friend to Join...
                      </div>
                    );
                  }
                  const car = CAR_DESIGNS[player.color];
                  return (
                    <div key={player.uid} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <DynamicUserAvatar alt={player.name} src={player.avatar} avatarKey={player.avatarKey} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                            {player.name} {player.uid === activeRoom.hostUid ? ' (Host)' : ''}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: car.body }} />
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {car.label} • Lane {player.seat + 1}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                        player.isReady || player.uid === activeRoom.hostUid ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}>
                        {player.isReady || player.uid === activeRoom.hostUid ? 'Ready' : 'Not Ready'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {myPlayerMeta && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Your Car Color:</span>
                  <div className="flex flex-wrap gap-2">
                    {CAR_COLOR_ORDER.map((cId) => {
                      const taken = activeRoom.players.some((p) => p.uid !== uid && p.color === cId);
                      const isMine = myPlayerMeta.color === cId;
                      return (
                        <button
                          key={cId}
                          type="button"
                          disabled={taken}
                          onClick={async () => {
                            try {
                              await changeRacingPlayerColor(activeRoom.id, uid, cId);
                            } catch (err: any) {
                              setLobbyError(err?.message || 'Color unavailable.');
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer disabled:opacity-40 ${
                            isMine ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-slate-900 dark:text-white' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: CAR_DESIGNS[cId].body }} />
                          <span>{CAR_DESIGNS[cId].label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeRoom.players.length < activeRoom.maxPlayers && selectablePeers.length > 0 && (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">Send Direct Invite to Friends</p>
                  <div className="flex flex-wrap gap-2">
                    {selectablePeers
                      .filter((peer) => !activeRoom.players.some((p) => p.uid === peer.uid))
                      .slice(0, 8)
                      .map((peer) => (
                        <button key={peer.uid} type="button" onClick={() => handleInviteFriendIntoWaitingRoom(peer)} className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer">
                          <UserPlus className="w-3.5 h-3.5 text-indigo-500" />
                          <span>{peer.name}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== ACTIVE RACE ARENA VIEW ==================== */}
          {viewMode === 'game' &&
            (gameMode !== 'online' || (activeRoom && activeRoom.status !== 'waiting')) && (
              <div className="space-y-3">
                {/* Compact Telemetry HUD Bar */}
                <div className="p-3 rounded-2xl bg-slate-900 text-white border border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 sm:gap-4 flex-wrap tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span data-testid="racing-hud-rank" className="text-xs sm:text-sm font-black text-amber-300">
                        {formatOrdinalRank(hudState.rank)} / {hudState.totalRacers}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Gauge className="w-4 h-4 text-cyan-400" />
                      <span data-testid="racing-hud-speed" className="text-xs sm:text-sm font-black">
                        {hudState.speedKmh} km/h
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] font-bold text-indigo-300">
                      Lap {hudState.currentLap}/{hudState.totalLaps}
                    </span>
                    <div className="text-xs font-bold text-emerald-300">
                      <span data-testid="racing-hud-distance">{hudState.distance}</span>m / {activeDistance}m
                    </div>
                    <div className="text-xs font-bold text-yellow-300">
                      Coins: <span data-testid="racing-hud-coins">{hudState.coins}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
                      <Flame className="w-3.5 h-3.5" />
                      <span>Nitro {hudState.nitroCharge}%</span>
                    </div>
                    {gameMode === 'time_trial' && localRaceMeta && (
                      <span className="text-[11px] font-bold text-amber-200">
                        {hudState.elapsedSec}s / Target {localRaceMeta.timeTrialTargetSec}s
                      </span>
                    )}
                    {hudState.boosted && (
                      <span className="px-2 py-0.5 rounded-md bg-cyan-500/25 text-cyan-300 text-[10px] font-black flex items-center gap-1">
                        <Zap className="w-3 h-3" /> NITRO ACTIVE
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {gameMode === 'online' && otherOnlinePlayers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportTargetUid(otherOnlinePlayers[0].uid);
                          setReportModalOpen(true);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                        <span className="hidden sm:inline">Report</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="leave-racing-room-btn"
                      onClick={handleLeaveRoom}
                      className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Exit Race</span>
                    </button>
                  </div>
                </div>

                {/* Live Track Progress Bar */}
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div className="relative h-4 rounded-full bg-slate-300 dark:bg-slate-900 overflow-visible flex items-center px-2">
                    <Flag className="w-3.5 h-3.5 text-slate-500 absolute right-1.5" />
                    {currentStandings.map((racer) => {
                      const pct = Math.min(96, Math.max(2, (racer.distance / activeDistance) * 94));
                      const car = CAR_DESIGNS[racer.color];
                      const disconnected =
                        gameMode === 'online' &&
                        racer.uid !== uid &&
                        Date.now() - racer.lastHeartbeatMs > 9000;
                      return (
                        <div
                          key={racer.uid}
                          title={`${racer.name}: ${Math.round(racer.distance)}m`}
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-150 flex items-center gap-0.5"
                          style={{ left: `${pct}%` }}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-2 shadow ${
                              racer.uid === uid ? 'border-white scale-110' : 'border-slate-900'
                            }`}
                            style={{ backgroundColor: car.body }}
                          />
                          {disconnected && <WifiOff className="w-2.5 h-2.5 text-rose-500" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2D Canvas Stage + Clean Overlays (zero backdrop-blur over active canvas) */}
                <div className="relative w-full max-w-[560px] mx-auto rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950 shadow-2xl">
                  <canvas
                    ref={canvasRef}
                    data-testid="racing-track-canvas"
                    className="block w-full aspect-[560/440] max-h-[430px] select-none touch-none"
                  />

                  {checkpointBanner && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-xl bg-slate-900/90 border border-cyan-400 text-cyan-200 text-xs font-extrabold pointer-events-none">
                      {checkpointBanner}
                    </div>
                  )}

                  {countdownLabel && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-slate-950/35">
                      <div
                        data-testid="racing-countdown-badge"
                        className="px-8 py-4 rounded-3xl bg-slate-950/90 border-2 border-amber-400 text-5xl sm:text-6xl font-black text-amber-300 shadow-2xl animate-pulse"
                      >
                        {countdownLabel}
                      </div>
                    </div>
                  )}

                  {/* Finish Podium Overlay */}
                  {((gameMode !== 'online' && localRaceMeta?.completed) ||
                    (gameMode === 'online' && activeRoom?.status === 'completed')) && (
                    <div
                      data-testid="racing-finish-overlay"
                      className="absolute inset-0 bg-slate-950/92 flex items-center justify-center p-4"
                    >
                      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl">
                        <div className="text-center space-y-1">
                          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-500 flex items-center justify-center mx-auto">
                            <Trophy className="w-6 h-6" />
                          </div>
                          <h3 className="text-lg font-black text-slate-900 dark:text-white">
                            {gameMode === 'challenge'
                              ? localRaceMeta?.challengePassed
                                ? 'Challenge Completed!'
                                : 'Challenge Failed — Try Again!'
                              : gameMode === 'time_trial'
                              ? localRaceMeta?.challengePassed
                                ? `Beat the Clock (${localRaceMeta.finishDurationSec}s)!`
                                : `Finished in ${localRaceMeta?.finishDurationSec}s`
                              : gameMode !== 'online'
                              ? `Finished ${formatOrdinalRank(hudState.rank)}!`
                              : `Winner: ${activeRoom?.winnerName || currentStandings[0]?.name || 'Champion'}`}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {RACING_CIRCUITS[activeCircuitId].name} • {activeDistance}m ({activeLaps} Lap{activeLaps > 1 ? 's' : ''})
                          </p>
                        </div>

                        {rewardClaimResult && (
                          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center gap-4 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Coins className="w-3.5 h-3.5 text-amber-500" />
                              +{rewardClaimResult.coinsEarned} Coins
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Zap className="w-3.5 h-3.5 text-indigo-500" />
                              +{rewardClaimResult.xpEarned} XP
                            </span>
                          </div>
                        )}

                        <div className="space-y-2 max-h-40 overflow-y-auto">
                          {currentStandings.map((racer, idx) => (
                            <div
                              key={racer.uid}
                              className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                                racer.uid === uid
                                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/50'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-black text-amber-600 dark:text-amber-400 w-7">
                                  {formatOrdinalRank(idx + 1)}
                                </span>
                                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: CAR_DESIGNS[racer.color].body }} />
                                <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {racer.name}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                                {Math.round(racer.distance)}m • {racer.coins} coins
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <button
                            type="button"
                            data-testid="racing-rematch-btn"
                            disabled={rematchBusy}
                            onClick={handleRematch}
                            className="py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{rematchBusy ? 'Creating...' : 'Race Again'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleLeaveRoom}
                            className="py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Back to Lobby</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Controls: Left, Brake, Gas, Nitro Boost, Right */}
                <div className="w-full max-w-[560px] mx-auto grid grid-cols-5 gap-2 pt-1 select-none">
                  <button
                    type="button"
                    data-testid="racing-steer-left"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setControl('left', true);
                    }}
                    onPointerUp={() => setControl('left', false)}
                    onPointerLeave={() => setControl('left', false)}
                    onPointerCancel={() => setControl('left', false)}
                    className="py-3 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 active:bg-rose-600 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 touch-none select-none shadow-md cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    <span>Left</span>
                  </button>

                  <button
                    type="button"
                    data-testid="racing-brake-btn"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setControl('down', true);
                      playRaceBrakeSound();
                    }}
                    onPointerUp={() => setControl('down', false)}
                    onPointerLeave={() => setControl('down', false)}
                    onPointerCancel={() => setControl('down', false)}
                    className="py-3 rounded-2xl bg-slate-200 dark:bg-slate-800 active:bg-amber-500 text-slate-800 dark:text-slate-200 active:text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 touch-none select-none cursor-pointer"
                  >
                    <ArrowDown className="w-5 h-5" />
                    <span>Brake</span>
                  </button>

                  <button
                    type="button"
                    data-testid="racing-throttle-btn"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setControl('up', true);
                    }}
                    onPointerUp={() => setControl('up', false)}
                    onPointerLeave={() => setControl('up', false)}
                    onPointerCancel={() => setControl('up', false)}
                    className="py-3 rounded-2xl bg-emerald-600 active:bg-emerald-500 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 touch-none select-none shadow-md cursor-pointer"
                  >
                    <ArrowUp className="w-5 h-5" />
                    <span>Gas</span>
                  </button>

                  <button
                    type="button"
                    data-testid="racing-nitro-btn"
                    disabled={hudState.nitroCharge < 35}
                    onClick={() => {
                      controlsRef.current.nitro = true;
                    }}
                    className="py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:opacity-95 disabled:opacity-45 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 touch-none select-none shadow-md cursor-pointer"
                  >
                    <Flame className="w-5 h-5" />
                    <span>Nitro</span>
                  </button>

                  <button
                    type="button"
                    data-testid="racing-steer-right"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setControl('right', true);
                    }}
                    onPointerUp={() => setControl('right', false)}
                    onPointerLeave={() => setControl('right', false)}
                    onPointerCancel={() => setControl('right', false)}
                    className="py-3 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 active:bg-rose-600 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 touch-none select-none shadow-md cursor-pointer"
                  >
                    <ArrowRight className="w-5 h-5" />
                    <span>Right</span>
                  </button>
                </div>

                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                  Use <strong>Arrow Keys / WASD</strong> to steer &amp; <strong>Space / Shift</strong> (or the <strong>Nitro</strong> button) for turbo speed!
                </p>
              </div>
            )}

          {reportNotice && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
              <span>{reportNotice}</span>
              <button type="button" onClick={() => setReportNotice(null)} className="font-bold cursor-pointer">✕</button>
            </div>
          )}
        </div>

        {/* Fair-Play Report Sub-Modal */}
        {reportModalOpen && (
          <div className="fixed inset-0 z-[60] bg-slate-950/75 flex items-center justify-center p-4">
            <form
              onSubmit={handleSubmitReport}
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl"
            >
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                <span>Report Player Behavior</span>
              </h4>
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-500">Driver</label>
                <select
                  value={reportTargetUid}
                  onChange={(e) => setReportTargetUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                >
                  {otherOnlinePlayers.map((p) => (
                    <option key={p.uid} value={p.uid}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-500">Reason</label>
                <input
                  type="text"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReportModalOpen(false)} className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={reportSubmitting} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer">
                  {reportSubmitting ? 'Sending...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
