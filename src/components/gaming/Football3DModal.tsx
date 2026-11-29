import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  CheckCircle2,
  Coins,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  advanceTournamentBracket,
  createFootballMatchState,
  createTournamentBracket,
  DEFAULT_FOOTBALL_CUSTOMIZATION,
  EMPTY_FOOTBALL_INPUT,
  FOOTBALL_SPECIAL_CHALLENGES,
  FootballCameraMode,
  FootballCustomization,
  FootballDifficulty,
  FootballGameMode,
  FootballInputState,
  FootballMatchPhase,
  FootballMatchState,
  FootballQuality,
  FootballTeamFormat,
  stepFootballEngine,
  TournamentMatchNode,
  triggerRefereePass,
} from '../../utils/footballEngine';
import {
  animatePlayerRig,
  buildFootballStadiumScene,
  FootballSceneContext,
  scheduleNextTick,
} from '../../utils/footballSceneBuilder';
import {
  computeLandscapeCameraRig,
  mapLandscapeDirectionalAxes,
  shouldPromptLandscapeRotation,
} from '../../utils/footballCamera';
import {
  isGameAudioMuted,
  playFootballGoalCheerSound,
  playFootballKickSound,
  playFootballNetSwishSound,
  playFootballPassSound,
  playFootballPostHitSound,
  playFootballSlideSound,
  playFootballWhistleSound,
  setGameAudioMuted,
} from '../../utils/gameAudio';
import {
  createFootballRoom,
  findFootballRoomByCode,
  finishFootballRoom,
  FootballLeaderboardScore,
  FootballMatchHistoryRecord,
  FootballRoom,
  getFootballRoomById,
  inviteFriendToFootballRoom,
  joinFootballRoom,
  leaveFootballRoom,
  loadLocalFootballCustomization,
  recordFootballMatchHistory,
  rememberActiveFootballRoom,
  saveFootballCustomization,
  startFootballRoomMatch,
  subscribeFootballHistory,
  subscribeFootballLeaderboard,
  subscribeFootballPlayers,
  subscribeFootballRoom,
  subscribePublicFootballRooms,
  submitFootballLeaderboardScore,
  switchFootballRoomTeam,
  syncFootballPlayerTelemetry,
} from '../../services/footballService';
import { FootballLobbyPanels, FootballLobbyTab } from './FootballLobbyPanels';

interface Football3DModalProps {
  initialRoomId?: string | null;
  onClose: () => void;
}

interface HudSnapshot {
  phase: FootballMatchPhase;
  period: 1 | 2;
  scoreA: number;
  scoreB: number;
  remainingSec: number;
  teamAName: string;
  teamBName: string;
  lastGoalTeam: 'A' | 'B' | null;
  lastScorerName: string;
  restartLabel: string;
  stamina: number;
  chargeRatio: number;
  activePlayerName: string;
  refereeAnnouncement: string;
  trainingHits: number;
  stats: FootballMatchState['stats'];
}

const MISSION_STORAGE_KEY = 'nexora_football_missions_v1';
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

function loadMissionProgressLocal(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MISSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveMissionProgressLocal(next: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MISSION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota error
  }
}

export const Football3DModal: React.FC<Football3DModalProps> = ({
  initialRoomId,
  onClose,
}) => {
  const {
    user,
    firebaseUser,
    isAuthenticated,
    acceptedFriends,
    userInventory,
    claimGamingReward,
  } = useApp();

  const myUid = firebaseUser?.uid || '';
  const isSignedIn = Boolean(isAuthenticated && myUid);

  const [screen, setScreen] = useState<'lobby' | 'match'>('lobby');
  const [lobbyTab, setLobbyTab] = useState<FootballLobbyTab>('play');

  // Match setup state
  const [mode, setMode] = useState<FootballGameMode>('quick_match');
  const [format, setFormat] = useState<FootballTeamFormat>('2v2');
  const [difficulty, setDifficulty] = useState<FootballDifficulty>('medium');
  const [durationSec, setDurationSec] = useState<number>(90);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(
    FOOTBALL_SPECIAL_CHALLENGES[0].id
  );
  const [cameraMode, setCameraMode] = useState<FootballCameraMode>('broadcast');
  const [quality, setQuality] = useState<FootballQuality>('auto');
  const [touchControlsMode, setTouchControlsMode] = useState<'auto' | 'on' | 'off'>('auto');
  const [muted, setMuted] = useState<boolean>(() => isGameAudioMuted());

  // Customization
  const [customization, setCustomization] = useState<FootballCustomization>(() => ({
    ...DEFAULT_FOOTBALL_CUSTOMIZATION,
    playerName: (user.name || 'Striker').split(' ')[0].slice(0, 14),
    ...(user.gamingStats?.footballCustomization || {}),
    ...(loadLocalFootballCustomization() || {}),
  }));

  // Career, Tournament, Missions & Ranks
  const [careerPoints, setCareerPoints] = useState<number>(
    () => user.gamingStats?.footballCareerPoints || 0
  );
  const [tournamentBracket, setTournamentBracket] = useState<TournamentMatchNode[]>(() =>
    createTournamentBracket(customization.teamName)
  );
  const [tournamentRound, setTournamentRound] = useState<
    'QF' | 'SF' | 'FINAL' | 'CHAMPION' | 'ELIMINATED'
  >('QF');
  const [missionProgress, setMissionProgress] = useState<Record<string, number>>(() => ({
    ...loadMissionProgressLocal(),
    ...(user.gamingStats?.dailyMissionProgress || {}),
  }));
  const [leaderboard, setLeaderboard] = useState<FootballLeaderboardScore[]>([]);
  const [history, setHistory] = useState<FootballMatchHistoryRecord[]>([]);

  // Online Multiplayer State
  const [activeRoom, setActiveRoom] = useState<FootballRoom | null>(null);
  const [publicRooms, setPublicRooms] = useState<FootballRoom[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [roomBusy, setRoomBusy] = useState(false);

  // Match HUD State
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [showIntroBanner, setShowIntroBanner] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [rewardResult, setRewardResult] = useState<{
    claimed: boolean;
    xpEarned: number;
    coinsEarned: number;
    description: string;
    challengePassed?: boolean;
  } | null>(null);
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });
  const [rotateBypassed, setRotateBypassed] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldPromptLandscapeRotation({
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
  });

  // Joystick visual thumb offset (-1..1)
  const [joystickUi, setJoystickUi] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const [isFullscreen, setIsFullscreen] = useState(false);

  // Mutable refs for 60fps Three.js loop
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneCtxRef = useRef<FootballSceneContext | null>(null);
  const matchStateRef = useRef<FootballMatchState | null>(null);
  const inputP1Ref = useRef<FootballInputState>({ ...EMPTY_FOOTBALL_INPUT });
  const inputP2Ref = useRef<FootballInputState>({ ...EMPTY_FOOTBALL_INPUT });
  const inputP3Ref = useRef<FootballInputState>({ ...EMPTY_FOOTBALL_INPUT });
  const keysHeldRef = useRef<Set<string>>(new Set());
  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const touchSprintRef = useRef(false);
  const shootHoldStartedRef = useRef<number | null>(null);
  const p2ShootHoldStartedRef = useRef<number | null>(null);
  const p3ShootHoldStartedRef = useRef<number | null>(null);
  const camModeRef = useRef<FootballCameraMode>(cameraMode);
  const pausedRef = useRef<boolean>(false);
  const netPulseRef = useRef<number>(0);
  const rewardClaimedForMatchRef = useRef<boolean>(false);
  const activeRoomRef = useRef<FootballRoom | null>(null);
  const remoteTelemetryRef = useRef<Map<string, any>>(new Map());
  const lastTelemetrySentMsRef = useRef<number>(0);

  camModeRef.current = cameraMode;
  pausedRef.current = isPaused;
  activeRoomRef.current = activeRoom;

  useEffect(() => {
    const onResize = () => {
      setIsTouchViewport(
        window.innerWidth < 1024 || 'ontouchstart' in window || navigator.maxTouchPoints > 0
      );
      setIsPortraitMobile(
        shouldPromptLandscapeRotation({
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        })
      );
      const ctx = sceneCtxRef.current;
      const mount = canvasMountRef.current;
      if (ctx && mount) {
        const w = Math.max(320, mount.clientWidth);
        const h = Math.max(180, mount.clientHeight);
        ctx.camera.aspect = w / h;
        ctx.camera.updateProjectionMatrix();
        ctx.renderer.setSize(w, h, false);
      }
    };
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      try {
        (window.screen as any)?.orientation?.unlock?.();
      } catch {}
    };
  }, []);

  // Track body dataset.state for lifecycle consistency
  useEffect(() => {
    if (screen === 'lobby') {
      document.body.dataset.state = 'title';
    } else if (isPaused) {
      document.body.dataset.state = 'paused';
    } else if (hud?.phase === 'fulltime') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
    return () => {
      delete document.body.dataset.state;
    };
  }, [screen, isPaused, hud?.phase]);

  // Subscribe Leaderboard, History & Public Waiting Rooms
  useEffect(() => {
    const unsubLb = subscribeFootballLeaderboard(setLeaderboard);
    const unsubPub = subscribePublicFootballRooms(setPublicRooms);
    const unsubHist = myUid ? subscribeFootballHistory(myUid, setHistory) : () => {};
    return () => {
      unsubLb();
      unsubPub();
      unsubHist();
    };
  }, [myUid]);

  // Load initialRoomId if launched from Invite or Reconnect
  useEffect(() => {
    if (!initialRoomId) return;
    let disposed = false;
    void getFootballRoomById(initialRoomId).then((rm) => {
      if (!disposed && rm) {
        setMode(rm.isPublic ? 'online' : 'private');
        setActiveRoom(rm);
      }
    });
    return () => {
      disposed = true;
    };
  }, [initialRoomId]);

  const handleStartMatchInstance = useCallback(
    (override?: {
      mode?: FootballGameMode;
      format?: FootballTeamFormat;
      difficulty?: FootballDifficulty;
      durationSec?: number;
      teamBName?: string;
      challengeId?: string;
      startScoreA?: number;
      startScoreB?: number;
    }) => {
      const m = override?.mode ?? mode;
      let fmt = override?.format ?? format;
      let diff = override?.difficulty ?? difficulty;
      let dur = override?.durationSec ?? durationSec;
      let teamBName = override?.teamBName || customization.teamBName || 'Solar Phoenix';
      let challengeId = override?.challengeId;
      let startScoreA = override?.startScoreA ?? 0;
      let startScoreB = override?.startScoreB ?? 0;

      if (m === 'local_3p' && (fmt === '1v1' || fmt === '2v2')) {
        fmt = '3v3';
      }

      if (m === 'challenge') {
        const ch =
          FOOTBALL_SPECIAL_CHALLENGES.find((c) => c.id === selectedChallengeId) ||
          FOOTBALL_SPECIAL_CHALLENGES[0];
        fmt = ch.format;
        diff = ch.difficulty;
        dur = ch.durationSec;
        challengeId = ch.id;
        startScoreA = ch.startScoreA ?? 0;
        startScoreB = ch.startScoreB ?? 0;
        teamBName = ch.title;
      } else if (m === 'tournament') {
        const currentMatchId =
          tournamentRound === 'SF' ? 'sf_1' : tournamentRound === 'FINAL' ? 'final' : 'qf_1';
        const node = tournamentBracket.find((n) => n.id === currentMatchId);
        teamBName = node?.awayName || teamBName;
        diff = tournamentRound === 'FINAL' ? 'hard' : tournamentRound === 'SF' ? 'medium' : diff;
      } else if (m === 'training') {
        teamBName = 'Training Pitch';
      }

      const myRoomMeta = activeRoom?.players.find((p) => p.uid === myUid);
      const p1Team =
        (m === 'online' || m === 'private') && myRoomMeta
          ? myRoomMeta.team
          : customization.player1Team || 'A';

      const state = createFootballMatchState({
        mode: m,
        format: fmt,
        difficulty: diff,
        playerName: customization.playerName,
        player2Name: customization.player2Name || 'Player 2',
        player3Name: customization.player3Name || 'Player 3',
        player1Team: p1Team,
        player2Team: customization.player2Team || 'B',
        player3Team: customization.player3Team || 'A',
        teamAName: customization.teamName,
        teamBName,
        teamAColor: customization.primaryColor,
        teamBColor: customization.teamBPrimaryColor || '#dc2626',
        teamAPlayerNames: customization.teamAPlayerNames,
        teamBPlayerNames: customization.teamBPlayerNames,
        matchDurationSec: dur,
        challengeId,
        startScoreA,
        startScoreB,
      });

      matchStateRef.current = state;
      rewardClaimedForMatchRef.current = false;
      setRewardResult(null);
      setIsPaused(false);
      setShowIntroBanner(true);
      window.setTimeout(() => setShowIntroBanner(false), 1100);
      setHud({
        phase: state.phase,
        period: state.period,
        scoreA: state.scoreA,
        scoreB: state.scoreB,
        remainingSec: state.remainingSec,
        teamAName: state.teamAName,
        teamBName: state.teamBName,
        lastGoalTeam: null,
        lastScorerName: '',
        restartLabel: '',
        stamina: 100,
        chargeRatio: 0,
        activePlayerName: customization.playerName,
        refereeAnnouncement: '',
        trainingHits: 0,
        stats: { ...state.stats },
      });
      setScreen('match');
      playFootballWhistleSound('kickoff');
      try {
        void (window.screen as any)?.orientation?.lock?.('landscape')?.catch?.(() => undefined);
      } catch {}
    },
    [
      activeRoom,
      mode,
      format,
      difficulty,
      durationSec,
      selectedChallengeId,
      tournamentRound,
      tournamentBracket,
      customization,
      myUid,
    ]
  );

  // Subscribe to Active Multiplayer Room & Players
  useEffect(() => {
    if (!activeRoom?.id) return;
    const unsubRoom = subscribeFootballRoom(activeRoom.id, (rm) => {
      if (!rm) {
        setActiveRoom(null);
        rememberActiveFootballRoom(null);
        return;
      }
      setActiveRoom(rm);
      if (rm.status === 'active' && screen === 'lobby') {
        const opp = rm.players.find((p) => p.team === 'B');
        handleStartMatchInstance({
          mode: rm.isPublic ? 'online' : 'private',
          format: rm.format,
          difficulty: 'medium',
          durationSec: rm.matchDurationSec,
          teamBName: opp?.name || customization.teamBName || 'Online Rival',
        });
      }
    });
    const unsubPlayers = subscribeFootballPlayers(activeRoom.id, (list) => {
      const map = new Map<string, any>();
      for (const item of list) {
        map.set(item.uid, item);
      }
      remoteTelemetryRef.current = map;
    });
    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [activeRoom?.id, screen, handleStartMatchInstance]);

  // Finalize Match Rewards & Progression once phase becomes 'fulltime'
  const finalizeMatchRewards = useCallback(
    async (finalState: FootballMatchState) => {
      if (rewardClaimedForMatchRef.current) return;
      rewardClaimedForMatchRef.current = true;

      const won = finalState.scoreA > finalState.scoreB;
      const draw = finalState.scoreA === finalState.scoreB;
      let challengePassed = false;

      if (finalState.mode === 'challenge' && finalState.challengeId) {
        if (finalState.challengeId === 'challenge_blitz_30s') {
          challengePassed =
            finalState.stats.firstGoalTimeSec !== null && finalState.stats.firstGoalTimeSec <= 30;
        } else if (finalState.challengeId === 'challenge_clean_sheet') {
          challengePassed = won && finalState.scoreB === 0;
        } else if (finalState.challengeId === 'challenge_power_cannon') {
          challengePassed = finalState.stats.teamAPowerGoalCount >= 1;
        } else if (finalState.challengeId === 'challenge_comeback_kings') {
          challengePassed = won && finalState.stats.trailedBeforeWinning;
        } else if (finalState.challengeId === 'challenge_pass_symphony') {
          challengePassed = finalState.stats.teamAPassChainGoalCount >= 1;
        } else if (finalState.challengeId === 'challenge_expert_slayer') {
          challengePassed = won && finalState.difficulty === 'expert';
        }
      }

      let tournamentWon = false;
      if (finalState.mode === 'tournament' && (tournamentRound === 'QF' || tournamentRound === 'SF' || tournamentRound === 'FINAL')) {
        const res = advanceTournamentBracket(
          tournamentBracket,
          tournamentRound,
          finalState.scoreA,
          finalState.scoreB,
          customization.teamName
        );
        setTournamentBracket(res.nextBracket);
        setTournamentRound(res.nextRound);
        tournamentWon = res.nextRound === 'CHAMPION';
      }

      if (finalState.mode === 'career') {
        const ptsDelta = won ? 30 : draw ? 12 : 4;
        setCareerPoints((prev) => prev + ptsDelta);
      }

      // Update Daily / Weekly / Challenge Mission Progress
      const todayKey = new Date().toISOString().slice(0, 10);
      const weekKey = `${todayKey.slice(0, 4)}-W${String(
        Math.ceil((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / (7 * 86400000))
      ).padStart(2, '0')}`;

      const nextMissions = { ...missionProgress };
      const addMetric = (metric: string, delta: number) => {
        if (delta <= 0) return;
        nextMissions[`daily_${metric}_${todayKey}`] =
          (nextMissions[`daily_${metric}_${todayKey}`] || 0) + delta;
        nextMissions[`weekly_${metric}_${weekKey}`] =
          (nextMissions[`weekly_${metric}_${weekKey}`] || 0) + delta;
      };
      addMetric('goals', finalState.stats.teamAGoals);
      addMetric('passes', finalState.stats.teamAPasses);
      addMetric('tackles', finalState.stats.teamATackles);
      if (won) addMetric('wins', 1);
      if (finalState.stats.teamALongGoalCount > 0) addMetric('long_goals', finalState.stats.teamALongGoalCount);
      if (tournamentWon) addMetric('tournaments', 1);
      if (challengePassed) {
        addMetric('challenges', 1);
        const chDef = FOOTBALL_SPECIAL_CHALLENGES.find((c) => c.id === finalState.challengeId);
        if (chDef) nextMissions[chDef.metric] = 1;
      }
      setMissionProgress(nextMissions);
      saveMissionProgressLocal(nextMissions);

      let achievementId: string | undefined;
      if (tournamentWon) achievementId = 'football_tournament_champ';
      else if (finalState.difficulty === 'expert' && won) achievementId = 'football_expert_slayer';
      else if (finalState.stats.teamAGoals >= 3) achievementId = 'football_hattrick';
      else if (finalState.stats.teamAGoals >= 1) achievementId = 'football_first_goal';

      const nonce = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const claimRes = await claimGamingReward(
        {
          game: 'football',
          mode: finalState.mode,
          format: finalState.format,
          difficulty: finalState.difficulty,
          goalsScored: finalState.stats.teamAGoals,
          goalsConceded: finalState.stats.teamBGoals,
          passesCompleted: finalState.stats.teamAPasses,
          tacklesWon: finalState.stats.teamATackles,
          won,
          draw,
          tournamentWon,
          completedChallenge: challengePassed,
          durationSec: Math.round(finalState.elapsedSec),
        },
        nonce,
        achievementId
      );

      setRewardResult({
        claimed: claimRes.claimed,
        xpEarned: claimRes.xpEarned,
        coinsEarned: claimRes.coinsEarned,
        description: claimRes.description || (won ? 'Stadium Victory!' : 'Match Complete'),
        challengePassed,
      });

      if (isSignedIn) {
        const room = activeRoomRef.current;
        if (room && room.hostUid === myUid) {
          void finishFootballRoom({
            room,
            scoreA: finalState.scoreA,
            scoreB: finalState.scoreB,
            winnerUid: won ? myUid : '',
            winnerName: won ? finalState.teamAName : finalState.teamBName,
          });
        }
        void submitFootballLeaderboardScore({
          uid: myUid,
          name: user.name || customization.playerName,
          avatar: user.photoURL || user.avatar,
          won,
          goals: finalState.stats.teamAGoals,
        });
        void recordFootballMatchHistory({
          mode:
            finalState.mode === 'online' || finalState.mode === 'private'
              ? 'multiplayer'
              : finalState.mode === 'tournament'
              ? 'tournament'
              : finalState.mode === 'challenge'
              ? 'challenge'
              : finalState.mode === 'local_2p'
              ? 'local_2p'
              : finalState.mode === 'local_3p'
              ? 'local_3p'
              : 'single',
          format: finalState.format,
          players: room ? room.participantUids : [myUid],
          playerNames: room
            ? room.players.map((p) => p.name)
            : [finalState.teamAName, finalState.teamBName],
          teamAName: finalState.teamAName,
          teamBName: finalState.teamBName,
          scoreA: finalState.scoreA,
          scoreB: finalState.scoreB,
          winnerTeam: won ? 'A' : draw ? 'draw' : 'B',
          playedAtMs: Date.now(),
        });
      }
    },
    [
      claimGamingReward,
      customization.playerName,
      customization.teamName,
      isSignedIn,
      missionProgress,
      myUid,
      tournamentBracket,
      tournamentRound,
      user.avatar,
      user.name,
      user.photoURL,
    ]
  );

  const handleRefereePass = useCallback((preferredTeam: 'A' | 'B' | 'alternate' = 'alternate') => {
    const simState = matchStateRef.current;
    if (!simState || pausedRef.current || simState.phase === 'fulltime') return;
    const refResult = triggerRefereePass(simState, preferredTeam);
    if (refResult) {
      playFootballWhistleSound('kickoff');
      playFootballPassSound();
      sceneCtxRef.current?.spawnParticleBurst(
        simState.ball.x,
        0.35,
        simState.ball.z,
        14,
        ['#facc15', '#ffffff', '#38bdf8'],
        5.2
      );
      setHud((prev) =>
        prev
          ? {
              ...prev,
              refereeAnnouncement: simState.referee.announcement,
            }
          : prev
      );
    }
  }, []);

  // Keyboard Listeners (WASD / Arrows / IJKL + Actions + Referee Pass + Window Blur Key Clear)
  useEffect(() => {
    if (screen !== 'match') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      keysHeldRef.current.add(code);

      const m = matchStateRef.current?.mode;
      const isLocal2p = m === 'local_2p';
      const isLocal3p = m === 'local_3p';
      const isLocalMulti = isLocal2p || isLocal3p;

      // Quick utility hotkeys
      if (code === 'KeyP' || code === 'Escape') {
        setIsPaused((prev) => !prev);
        return;
      }
      if (code === 'KeyC') {
        setCameraMode((prev) =>
          prev === 'broadcast' ? 'action' : prev === 'action' ? 'dynamic' : 'broadcast'
        );
        return;
      }
      if (code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          setGameAudioMuted(next);
          return next;
        });
        return;
      }
      if (code === 'KeyB') {
        handleRefereePass('alternate');
        return;
      }

      // P1 Action Triggers
      if ((isLocalMulti && code === 'KeyF') || (!isLocalMulti && code === 'Space')) {
        inputP1Ref.current.passPressed = true;
      }
      if ((isLocalMulti && code === 'KeyR') || (!isLocalMulti && code === 'KeyK')) {
        inputP1Ref.current.throughPressed = true;
      }
      if ((isLocalMulti && code === 'KeyT') || (!isLocalMulti && code === 'KeyL')) {
        inputP1Ref.current.tacklePressed = true;
      }
      if ((isLocalMulti && code === 'Space') || (!isLocalMulti && code === 'KeyI')) {
        inputP1Ref.current.jumpPressed = true;
      }
      if (code === 'KeyQ') {
        inputP1Ref.current.switchPressed = true;
      }
      if ((isLocalMulti && code === 'KeyG') || (!isLocalMulti && code === 'KeyJ')) {
        if (shootHoldStartedRef.current === null) {
          shootHoldStartedRef.current = performance.now();
          inputP1Ref.current.shootHeld = true;
        }
      }

      // P2 Action Triggers in Local 2P / 3P Mode
      if (isLocalMulti) {
        if (code === 'Comma') inputP2Ref.current.passPressed = true;
        if (code === 'Slash') inputP2Ref.current.throughPressed = true;
        if (code === 'Semicolon') inputP2Ref.current.tacklePressed = true;
        if (code === 'Quote') inputP2Ref.current.switchPressed = true;
        if (code === 'Period') {
          if (p2ShootHoldStartedRef.current === null) {
            p2ShootHoldStartedRef.current = performance.now();
            inputP2Ref.current.shootHeld = true;
          }
        }
      }

      // P3 Action Triggers in Local 3P Mode (I/J/K/L move + U Pass, O Shoot, H Through, N Tackle, Y Switch)
      if (isLocal3p) {
        if (code === 'KeyU') inputP3Ref.current.passPressed = true;
        if (code === 'KeyH') inputP3Ref.current.throughPressed = true;
        if (code === 'KeyN') inputP3Ref.current.tacklePressed = true;
        if (code === 'KeyY') inputP3Ref.current.switchPressed = true;
        if (code === 'KeyO') {
          if (p3ShootHoldStartedRef.current === null) {
            p3ShootHoldStartedRef.current = performance.now();
            inputP3Ref.current.shootHeld = true;
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      keysHeldRef.current.delete(code);
      const m = matchStateRef.current?.mode;
      const isLocalMulti = m === 'local_2p' || m === 'local_3p';
      const isLocal3p = m === 'local_3p';

      if ((isLocalMulti && code === 'KeyG') || (!isLocalMulti && code === 'KeyJ')) {
        const heldMs =
          shootHoldStartedRef.current !== null ? performance.now() - shootHoldStartedRef.current : 120;
        shootHoldStartedRef.current = null;
        inputP1Ref.current.shootHeld = false;
        inputP1Ref.current.shootReleased = true;
        inputP1Ref.current.shootChargeRatio = Math.min(1, Math.max(0.25, heldMs / 750));
      }

      if (isLocalMulti && code === 'Period') {
        const heldMs =
          p2ShootHoldStartedRef.current !== null
            ? performance.now() - p2ShootHoldStartedRef.current
            : 120;
        p2ShootHoldStartedRef.current = null;
        inputP2Ref.current.shootHeld = false;
        inputP2Ref.current.shootReleased = true;
        inputP2Ref.current.shootChargeRatio = Math.min(1, Math.max(0.25, heldMs / 750));
      }

      if (isLocal3p && code === 'KeyO') {
        const heldMs =
          p3ShootHoldStartedRef.current !== null
            ? performance.now() - p3ShootHoldStartedRef.current
            : 120;
        p3ShootHoldStartedRef.current = null;
        inputP3Ref.current.shootHeld = false;
        inputP3Ref.current.shootReleased = true;
        inputP3Ref.current.shootChargeRatio = Math.min(1, Math.max(0.25, heldMs / 750));
      }
    };

    const clearKeys = () => {
      keysHeldRef.current.clear();
      shootHoldStartedRef.current = null;
      p2ShootHoldStartedRef.current = null;
      p3ShootHoldStartedRef.current = null;
      joystickVecRef.current = { x: 0, z: 0 };
      touchSprintRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [screen, handleRefereePass]);

  // Main Three.js WebGL Mount & Game Loop (runs strictly while screen === 'match')
  useEffect(() => {
    if (screen !== 'match') return;
    const mountEl = canvasMountRef.current;
    const state = matchStateRef.current;
    if (!mountEl || !state) return;

    const ctx = buildFootballStadiumScene({
      container: mountEl,
      pitch: state.pitch,
      players: state.players,
      customization,
      quality,
    });
    sceneCtxRef.current = ctx;

    let lastTime = performance.now();
    let elapsedTotal = 0;
    let lastHudSync = 0;
    let tickHandle: { cancel: () => void } | null = null;
    let unmounted = false;

    const tick = () => {
      if (unmounted) return;
      const now = performance.now();
      const dtRaw = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const simState = matchStateRef.current;
      if (!simState) return;

      if (!pausedRef.current && simState.phase !== 'fulltime') {
        const dtSim = simState.phase === 'goal_celebration' ? dtRaw * 0.68 : dtRaw;
        elapsedTotal += dtSim;

        // Gather directional axes from Keyboard + Touch Joystick (Horizontal 16:9 -X -> +X camera)
        const keys = keysHeldRef.current;
        const isLocal2p = simState.mode === 'local_2p';
        const isLocal3p = simState.mode === 'local_3p';
        const isLocalMulti = isLocal2p || isLocal3p;

        const joy = joystickVecRef.current;
        const p1Axes = mapLandscapeDirectionalAxes({
          up: keys.has('KeyW') || (!isLocalMulti && keys.has('ArrowUp')),
          down: keys.has('KeyS') || (!isLocalMulti && keys.has('ArrowDown')),
          left: keys.has('KeyA') || (!isLocalMulti && keys.has('ArrowLeft')),
          right: keys.has('KeyD') || (!isLocalMulti && keys.has('ArrowRight')),
          joyX: joy.x,
          joyY: joy.z,
        });

        inputP1Ref.current.moveX = p1Axes.moveX;
        inputP1Ref.current.moveZ = p1Axes.moveZ;
        inputP1Ref.current.sprint =
          keys.has('ShiftLeft') || (!isLocalMulti && keys.has('ShiftRight')) || touchSprintRef.current;

        if (shootHoldStartedRef.current !== null) {
          inputP1Ref.current.shootChargeRatio = Math.min(
            1,
            (now - shootHoldStartedRef.current) / 750
          );
        }

        if (isLocalMulti) {
          const p2Axes = mapLandscapeDirectionalAxes({
            up: keys.has('ArrowUp'),
            down: keys.has('ArrowDown'),
            left: keys.has('ArrowLeft'),
            right: keys.has('ArrowRight'),
          });
          inputP2Ref.current.moveX = p2Axes.moveX;
          inputP2Ref.current.moveZ = p2Axes.moveZ;
          inputP2Ref.current.sprint = keys.has('ShiftRight');
          if (p2ShootHoldStartedRef.current !== null) {
            inputP2Ref.current.shootChargeRatio = Math.min(
              1,
              (now - p2ShootHoldStartedRef.current) / 750
            );
          }
        }

        if (isLocal3p) {
          const p3Axes = mapLandscapeDirectionalAxes({
            up: keys.has('KeyI'),
            down: keys.has('KeyK'),
            left: keys.has('KeyJ'),
            right: keys.has('KeyL'),
          });
          inputP3Ref.current.moveX = p3Axes.moveX;
          inputP3Ref.current.moveZ = p3Axes.moveZ;
          inputP3Ref.current.sprint = keys.has('BracketLeft');
          if (p3ShootHoldStartedRef.current !== null) {
            inputP3Ref.current.shootChargeRatio = Math.min(
              1,
              (now - p3ShootHoldStartedRef.current) / 750
            );
          }
        }

        // Apply remote player sync in Online Multiplayer rooms (supports multiple guests & chosen teams!)
        const room = activeRoomRef.current;
        if (room && room.status === 'active' && isSignedIn) {
          const isHost = room.hostUid === myUid;
          const remotes = remoteTelemetryRef.current;
          if (isHost) {
            let cursorA = 0;
            let cursorB = 0;
            const teamACands = simState.players.filter(
              (p) => p.team === 'A' && p.role !== 'gk' && p.id !== simState.activeP1Id
            );
            const teamBCands = simState.players.filter(
              (p) => p.team === 'B' && p.role !== 'gk' && p.id !== simState.activeP1Id
            );
            for (const guestMeta of room.players) {
              if (guestMeta.uid === myUid) continue;
              const guestTelem = remotes.get(guestMeta.uid);
              const guestAvatar =
                guestMeta.team === 'A'
                  ? teamACands[cursorA++]
                  : teamBCands[cursorB++];
              if (guestTelem && guestAvatar) {
                guestAvatar.x = guestTelem.x;
                guestAvatar.z = guestTelem.z;
                guestAvatar.yaw = guestTelem.yaw;
              }
            }
          }
        }

        const simEvents = stepFootballEngine(
          simState,
          dtSim,
          inputP1Ref.current,
          inputP2Ref.current,
          inputP3Ref.current
        );

        // Consume one-shot button edges cleanly after stepping physics
        inputP1Ref.current.passPressed = false;
        inputP1Ref.current.throughPressed = false;
        inputP1Ref.current.shootReleased = false;
        inputP1Ref.current.tacklePressed = false;
        inputP1Ref.current.jumpPressed = false;
        inputP1Ref.current.switchPressed = false;

        inputP2Ref.current.passPressed = false;
        inputP2Ref.current.throughPressed = false;
        inputP2Ref.current.shootReleased = false;
        inputP2Ref.current.tacklePressed = false;
        inputP2Ref.current.jumpPressed = false;
        inputP2Ref.current.switchPressed = false;

        inputP3Ref.current.passPressed = false;
        inputP3Ref.current.throughPressed = false;
        inputP3Ref.current.shootReleased = false;
        inputP3Ref.current.tacklePressed = false;
        inputP3Ref.current.jumpPressed = false;
        inputP3Ref.current.switchPressed = false;

        // If client in online room, blend authoritative ball & host from Firestore telemetry
        if (room && room.status === 'active' && isSignedIn && room.hostUid !== myUid) {
          const hostTelem = remoteTelemetryRef.current.get(room.hostUid);
          if (hostTelem && typeof hostTelem.ballX === 'number') {
            simState.ball.x = hostTelem.ballX;
            simState.ball.y = hostTelem.ballY ?? simState.ball.y;
            simState.ball.z = hostTelem.ballZ ?? simState.ball.z;
            simState.scoreA = hostTelem.scoreA ?? simState.scoreA;
            simState.scoreB = hostTelem.scoreB ?? simState.scoreB;
            if (typeof hostTelem.remainingSec === 'number') {
              simState.remainingSec = hostTelem.remainingSec;
            }
          }
        }

        // Throttled Firestore multiplayer telemetry push (10Hz)
        if (room && room.status === 'active' && isSignedIn && now - lastTelemetrySentMsRef.current > 110) {
          lastTelemetrySentMsRef.current = now;
          const myPlayer = simState.players.find((p) => p.id === simState.activeP1Id) || simState.players[0];
          const myRoomMeta = room.players.find((p) => p.uid === myUid);
          const isHost = room.hostUid === myUid;
          void syncFootballPlayerTelemetry({
            uid: myUid,
            roomId: room.id,
            participantUids: room.participantUids,
            team: myRoomMeta?.team || (isHost ? 'A' : 'B'),
            name: customization.playerName,
            x: myPlayer.x,
            y: myPlayer.y,
            z: myPlayer.z,
            vx: myPlayer.vx,
            vz: myPlayer.vz,
            yaw: myPlayer.yaw,
            animState: myPlayer.animState,
            ...(isHost
              ? {
                  ballX: simState.ball.x,
                  ballY: simState.ball.y,
                  ballZ: simState.ball.z,
                  ballVx: simState.ball.vx,
                  ballVy: simState.ball.vy,
                  ballVz: simState.ball.vz,
                  scoreA: simState.scoreA,
                  scoreB: simState.scoreB,
                  remainingSec: simState.remainingSec,
                }
              : {}),
            lastHeartbeatMs: Date.now(),
          });
        }

        // Audio & Particle FX from simulation events
        for (const ev of simEvents) {
          if (ev.type === 'kick' || ev.type === 'power_kick') {
            playFootballKickSound(ev.intensity ?? 0.65);
            ctx.spawnParticleBurst(
              ev.x,
              ev.y,
              ev.z,
              ev.type === 'power_kick' ? 16 : 8,
              ['#facc15', '#38bdf8', '#ffffff'],
              ev.type === 'power_kick' ? 6.5 : 3.5
            );
          } else if (ev.type === 'pass') {
            playFootballPassSound();
            ctx.spawnParticleBurst(ev.x, 0.12, ev.z, 5, ['#4ade80', '#ffffff'], 2.4);
          } else if (ev.type === 'referee_pass') {
            playFootballWhistleSound('kickoff');
            playFootballPassSound();
            ctx.spawnParticleBurst(
              ev.x,
              0.3,
              ev.z,
              14,
              ['#facc15', '#ffffff', '#38bdf8'],
              4.8
            );
          } else if (ev.type === 'post_hit') {
            playFootballPostHitSound();
            netPulseRef.current = 0.7;
            ctx.spawnParticleBurst(ev.x, ev.y, ev.z, 12, ['#f8fafc', '#f59e0b'], 5.2);
          } else if (ev.type === 'net_swish') {
            playFootballNetSwishSound();
            netPulseRef.current = 1.0;
          } else if (ev.type === 'slide' || ev.type === 'tackle') {
            playFootballSlideSound();
            ctx.spawnParticleBurst(ev.x, 0.1, ev.z, 9, ['#15803d', '#22c55e', '#a16207'], 3.2);
          } else if (ev.type === 'whistle_kickoff' || ev.type === 'foul' || ev.type === 'offside') {
            playFootballWhistleSound('kickoff');
          } else if (ev.type === 'whistle_halftime' || ev.type === 'whistle_fulltime') {
            playFootballWhistleSound('fulltime');
          } else if (ev.type === 'gk_save') {
            playFootballNetSwishSound();
          } else if (ev.type === 'goal') {
            playFootballGoalCheerSound();
            ctx.spawnParticleBurst(
              ev.x,
              1.4,
              ev.z,
              42,
              ['#facc15', '#38bdf8', '#f43f5e', '#22c55e', '#ffffff'],
              8.5
            );
          }
        }

        netPulseRef.current = Math.max(0, netPulseRef.current - dtSim * 1.4);

        // Sync 3D Ball Mesh & Spin
        ctx.ballMesh.position.set(simState.ball.x, simState.ball.y, simState.ball.z);
        ctx.ballMesh.rotation.x += simState.ball.vz * dtSim * 2.2;
        ctx.ballMesh.rotation.z -= simState.ball.vx * dtSim * 2.2;

        // Training Target Marker
        ctx.targetRingMesh.visible = simState.mode === 'training';
        if (ctx.targetRingMesh.visible) {
          ctx.targetRingMesh.position.set(simState.trainingTargetX, 1.15, simState.trainingTargetZ);
        }

        // Sync Articulated 3D Player Rigs & Live Referee Rig
        for (const p of simState.players) {
          const rig = ctx.playerRigs.get(p.id);
          if (!rig) continue;
          animatePlayerRig(
            rig,
            p,
            elapsedTotal,
            dtSim,
            p.id === simState.activeP1Id,
            p.id === simState.activeP2Id,
            p.id === simState.activeP3Id
          );
        }
        animatePlayerRig(
          ctx.refereeRig,
          simState.referee,
          elapsedTotal,
          dtSim,
          true,
          false,
          false
        );

        // Update animated crowd & pooled particles
        ctx.updateCrowdAndParticles(
          dtSim,
          elapsedTotal,
          simState.phase === 'goal_celebration',
          netPulseRef.current
        );

        // Smooth Dynamic Horizontal 16:9 Broadcast Camera Following Ball + Active Player
        const activeP1 = simState.players.find((p) => p.id === simState.activeP1Id) || simState.players[0];
        const focusX = simState.ball.x * 0.65 + activeP1.x * 0.35;
        const focusZ = simState.ball.z * 0.68 + activeP1.z * 0.32;
        const scorer =
          simState.phase === 'goal_celebration'
            ? simState.players.find((p) => p.team === simState.lastGoalTeam && p.role !== 'gk') || activeP1
            : null;
        const rig = computeLandscapeCameraRig({
          camMode: camModeRef.current,
          phase: simState.phase,
          focusX,
          focusZ,
          elapsedTotal,
          scorer: scorer ? { x: scorer.x, z: scorer.z } : null,
          pitchLength: simState.pitch.length,
          pitchWidth: simState.pitch.width,
        });
        _camTargetPos.set(rig.pos[0], rig.pos[1], rig.pos[2]);
        _camTargetLook.set(rig.look[0], rig.look[1], rig.look[2]);

        ctx.camera.position.lerp(_camTargetPos, 1 - Math.exp(-5.5 * dtRaw));
        ctx.camera.lookAt(_camTargetLook);

        // Throttled HUD snapshot update (~10Hz or immediately on key match events)
        if (
          now - lastHudSync > 100 ||
          simEvents.some(
            (e) =>
              e.type === 'goal' ||
              e.type === 'referee_pass' ||
              e.type === 'whistle_halftime' ||
              e.type === 'whistle_fulltime' ||
              e.type === 'foul' ||
              e.type === 'offside'
          )
        ) {
          lastHudSync = now;
          const p1Stam = Math.round(activeP1?.stamina ?? 100);
          setHud({
            phase: simState.phase,
            period: simState.period,
            scoreA: simState.scoreA,
            scoreB: simState.scoreB,
            remainingSec: simState.remainingSec,
            teamAName: simState.teamAName,
            teamBName: simState.teamBName,
            lastGoalTeam: simState.lastGoalTeam,
            lastScorerName: simState.lastScorerName,
            restartLabel: simState.restartLabel,
            stamina: p1Stam,
            chargeRatio: inputP1Ref.current.shootHeld ? inputP1Ref.current.shootChargeRatio : 0,
            activePlayerName: activeP1?.name || customization.playerName,
            refereeAnnouncement: simState.referee.announcement,
            trainingHits: simState.trainingTargetsHit,
            stats: { ...simState.stats },
          });
        }

        if (
          simEvents.some((e) => e.type === 'whistle_fulltime') ||
          (simState.phase as FootballMatchPhase) === 'fulltime'
        ) {
          void finalizeMatchRewards(simState);
        }
      }

      ctx.renderer.render(ctx.scene, ctx.camera);
      tickHandle = scheduleNextTick(ctx.renderer, ctx.isSoftwareGl, tick);
    };

    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              ctx.resize(entry.contentRect.width, entry.contentRect.height);
            }
          })
        : null;
    if (resizeObs) resizeObs.observe(mountEl);

    tickHandle = scheduleNextTick(ctx.renderer, ctx.isSoftwareGl, tick);

    return () => {
      unmounted = true;
      if (tickHandle) tickHandle.cancel();
      if (resizeObs) resizeObs.disconnect();
      ctx.dispose();
      sceneCtxRef.current = null;
    };
  }, [screen, customization, quality, isSignedIn, myUid, finalizeMatchRewards]);

  // Apply quality changes live without rebuilding stadium
  useEffect(() => {
    if (sceneCtxRef.current) {
      sceneCtxRef.current.setQuality(quality);
    }
  }, [quality]);

  // Online Room Action Handlers
  const handleCreateOnlineRoom = async (isPublic: boolean) => {
    if (!isSignedIn) return;
    setRoomBusy(true);
    setRoomError(null);
    try {
      const rm = await createFootballRoom({
        host: { uid: myUid, name: user.name || 'Player 1', avatar: user.photoURL || user.avatar || '' },
        format,
        isPublic,
        matchDurationSec: durationSec,
      });
      setActiveRoom(rm);
    } catch (err: any) {
      setRoomError(err?.message || 'Unable to create match room.');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleJoinByCode = async () => {
    if (!isSignedIn || joinCodeInput.trim().length < 4) return;
    setRoomBusy(true);
    setRoomError(null);
    try {
      const found = await findFootballRoomByCode(joinCodeInput);
      if (!found) {
        setRoomError('No waiting room found with that Room Code.');
        setRoomBusy(false);
        return;
      }
      const joined = await joinFootballRoom({
        roomId: found.id,
        player: { uid: myUid, name: user.name || 'Player', avatar: user.photoURL || user.avatar || '' },
      });
      setActiveRoom(joined);
    } catch (err: any) {
      setRoomError(err?.message || 'Could not join room.');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleJoinRoomId = async (roomId: string) => {
    if (!isSignedIn) return;
    setRoomBusy(true);
    setRoomError(null);
    try {
      const joined = await joinFootballRoom({
        roomId,
        player: { uid: myUid, name: user.name || 'Player', avatar: user.photoURL || user.avatar || '' },
      });
      setActiveRoom(joined);
    } catch (err: any) {
      setRoomError(err?.message || 'Unable to join room.');
    } finally {
      setRoomBusy(false);
    }
  };

  const showTouchControls =
    touchControlsMode === 'on' || (touchControlsMode === 'auto' && isTouchViewport);

  // Virtual Joystick Pointer Handlers (with setPointerCapture for reliable multi-touch!)
  const joystickOriginRef = useRef<{ x: number; y: number } | null>(null);
  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    joystickOriginRef.current = { x: cx, y: cy };
    const maxR = rect.width * 0.4;
    const nx = THREE.MathUtils.clamp((e.clientX - cx) / maxR, -1, 1);
    const ny = THREE.MathUtils.clamp((e.clientY - cy) / maxR, -1, 1);
    joystickVecRef.current = { x: nx, z: ny };
    setJoystickUi({ x: nx, y: ny, active: true });
  };
  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = joystickOriginRef.current;
    if (!origin) return;
    const maxR = 46;
    const nx = THREE.MathUtils.clamp((e.clientX - origin.x) / maxR, -1, 1);
    const ny = THREE.MathUtils.clamp((e.clientY - origin.y) / maxR, -1, 1);
    joystickVecRef.current = { x: nx, z: ny };
    setJoystickUi({ x: nx, y: ny, active: true });
  };
  const handleJoystickUp = () => {
    joystickOriginRef.current = null;
    joystickVecRef.current = { x: 0, z: 0 };
    setJoystickUi({ x: 0, y: 0, active: false });
  };

  const formatTimer = (sec: number) => {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const toggleMatchFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => undefined);
      } else {
        void modalRootRef.current?.requestFullscreen?.().catch(() => undefined);
      }
    } catch {
      // ignore unsupported browser fullscreen
    }
  }, []);

  const exitMatchToLobby = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => undefined);
      }
      (window.screen as any)?.orientation?.unlock?.();
    } catch {}
    setScreen('lobby');
  }, []);

  return (
    <div
      ref={modalRootRef}
      data-testid="football-3d-modal"
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden ${
        screen === 'match' ? 'bg-black p-0' : 'bg-slate-950/95 p-0 sm:p-3'
      }`}
    >
      <div
        className={
          screen === 'match'
            ? 'relative w-screen h-dvh bg-black flex flex-col overflow-hidden'
            : 'relative w-full h-full max-w-7xl max-h-[96vh] sm:rounded-3xl bg-slate-950 border border-emerald-500/30 shadow-2xl flex flex-col overflow-hidden'
        }
      >
        {/* Compact Modal Header (Lobby only; Match screen uses clean floating stadium HUD!) */}
        {screen === 'lobby' && (
          <header className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 border-b border-emerald-500/25 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 font-black text-base shrink-0">
                ⚽
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight truncate">
                  NEXORA 3D Mini Football
                </h2>
                <p className="text-[11px] text-emerald-300/90 truncate">
                  Full 3D Stadium • 10 Modes • 1–3 Players + Live Referee • Online PvP
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="close-football-modal-btn"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close 3D Mini Football"
            >
              <X className="w-5 h-5" />
            </button>
          </header>
        )}

        {/* LOBBY SCREEN */}
        {screen === 'lobby' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <FootballLobbyPanels
              tab={lobbyTab}
              setTab={setLobbyTab}
              mode={mode}
              setMode={setMode}
              format={format}
              setFormat={setFormat}
              difficulty={difficulty}
              setDifficulty={setDifficulty}
              durationSec={durationSec}
              setDurationSec={setDurationSec}
              selectedChallengeId={selectedChallengeId}
              setSelectedChallengeId={setSelectedChallengeId}
              cameraMode={cameraMode}
              setCameraMode={setCameraMode}
              quality={quality}
              setQuality={setQuality}
              touchControlsMode={touchControlsMode}
              setTouchControlsMode={setTouchControlsMode}
              muted={muted}
              onToggleMute={() => {
                const next = !muted;
                setMuted(next);
                setGameAudioMuted(next);
              }}
              customization={customization}
              onChangeCustomization={(next) => {
                setCustomization(next);
                void saveFootballCustomization(myUid || undefined, next, user.gamingStats);
              }}
              inventory={userInventory}
              tournamentBracket={tournamentBracket}
              tournamentRound={tournamentRound}
              onResetTournament={() => {
                setTournamentBracket(createTournamentBracket(customization.teamName));
                setTournamentRound('QF');
              }}
              missionProgress={missionProgress}
              careerPoints={careerPoints}
              footballStats={{
                wins: user.gamingStats?.footballWins || 0,
                goals: user.gamingStats?.footballGoals || 0,
                matches: user.gamingStats?.footballMatches || 0,
                tournaments: user.gamingStats?.footballTournamentsWon || 0,
              }}
              leaderboard={leaderboard}
              history={history}
              isSignedIn={isSignedIn}
              currentUid={myUid}
              friends={acceptedFriends}
              activeRoom={activeRoom}
              publicRooms={publicRooms}
              joinCodeInput={joinCodeInput}
              setJoinCodeInput={setJoinCodeInput}
              roomError={roomError}
              roomBusy={roomBusy}
              onCreateOnlineRoom={handleCreateOnlineRoom}
              onJoinByCode={handleJoinByCode}
              onJoinRoomId={handleJoinRoomId}
              onSwitchRoomTeam={async (team) => {
                if (!activeRoom || !myUid) return;
                setRoomBusy(true);
                try {
                  const updated = await switchFootballRoomTeam(activeRoom, myUid, team);
                  setActiveRoom(updated);
                } catch (err: any) {
                  setRoomError(err?.message || 'Unable to switch team.');
                } finally {
                  setRoomBusy(false);
                }
              }}
              onInviteFriend={(f) => {
                if (activeRoom) {
                  void inviteFriendToFootballRoom({
                    room: activeRoom,
                    host: {
                      uid: myUid,
                      name: user.name || 'Host',
                      avatar: user.photoURL || user.avatar || '',
                    },
                    peer: { uid: f.uid, name: f.name },
                  });
                }
              }}
              onLeaveRoom={() => {
                if (activeRoom) void leaveFootballRoom(activeRoom, myUid);
                setActiveRoom(null);
              }}
              onStartOnlineMatch={() => {
                if (activeRoom) void startFootballRoomMatch(activeRoom.id);
              }}
              onStartOfflineMatch={() => handleStartMatchInstance()}
            />
          </div>
        )}

        {/* ACTIVE FULL-VIEWPORT LANDSCAPE 3D STADIUM VIEW */}
        {screen === 'match' && (
          <div className="relative flex-1 w-full h-full select-none overflow-hidden bg-black">
            <div
              data-testid="football-landscape-stage"
              className="relative w-full h-full overflow-hidden bg-slate-950"
            >
              {/* Dedicated Empty WebGL Mount Container (never add backdrop-blur on sibling HUDs!) */}
              <div
                ref={canvasMountRef}
                data-testid="football-3d-canvas-container"
                className="w-full h-full"
              />

            {/* Unified Top Broadcast Scoreboard + Utility Controls (Zero Overlap on 390px Mobile) */}
            <div className="absolute top-2 inset-x-2 sm:inset-x-4 z-20 flex items-start justify-between gap-2 pointer-events-none">
              <div className="hidden sm:block w-40 shrink-0" />
              {hud ? (
                <div className="pointer-events-none flex-1 min-w-0 flex flex-col items-start sm:items-center gap-1">
                  <div className="px-2.5 sm:px-5 py-1 sm:py-1.5 rounded-2xl bg-slate-950/90 border border-slate-700/80 shadow-xl flex items-center gap-2 sm:gap-4 text-[11px] sm:text-xs max-w-full">
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: customization.primaryColor }}
                      />
                      <span className="font-black text-white max-w-[54px] sm:max-w-[130px] truncate">
                        {hud.teamAName}
                      </span>
                    </div>
                    <div className="px-2 sm:px-2.5 py-0.5 rounded-lg bg-slate-900 border border-emerald-500/40 font-black text-xs sm:text-base text-white tabular-nums whitespace-nowrap shrink-0">
                      {hud.scoreA} – {hud.scoreB}
                    </div>
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-black text-white max-w-[54px] sm:max-w-[130px] truncate">
                        {hud.teamBName}
                      </span>
                      <span
                        className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: customization.teamBPrimaryColor || '#dc2626' }}
                      />
                    </div>
                    <div className="pl-1.5 sm:pl-2 border-l border-slate-700 font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap shrink-0 flex items-center gap-1.5">
                      {mode !== 'training' && (
                        <span className="text-[10px] px-1 rounded bg-slate-800 text-emerald-300">
                          {hud.period}H
                        </span>
                      )}
                      <span>
                        {mode === 'training' ? `Hits: ${hud.trainingHits}` : formatTimer(hud.remainingSec)}
                      </span>
                    </div>
                  </div>

                  {/* Stamina, Power Bar & Interactive Referee Pass Bar */}
                  <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-xl bg-slate-950/90 border border-slate-800 text-[10px] font-bold text-slate-300">
                    <span className="text-cyan-300 max-w-[84px] truncate">{hud.activePlayerName}</span>
                    <div className="w-10 sm:w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{ width: `${hud.stamina}%` }}
                      />
                    </div>
                    {hud.chargeRatio > 0.05 && (
                      <div className="flex items-center gap-1 text-amber-300">
                        <span>PWR</span>
                        <div className="w-10 sm:w-12 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-amber-400"
                            style={{ width: `${Math.round(hud.chargeRatio * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-1 pl-1 border-l border-slate-700">
                      <button
                        type="button"
                        data-testid="football-ref-pass-a-btn"
                        onClick={() => handleRefereePass('A')}
                        className="px-1.5 py-0.5 rounded bg-sky-600/85 hover:bg-sky-500 text-white text-[9px] font-black cursor-pointer"
                        title="Referee Pass to Team A"
                      >
                        Ref→A
                      </button>
                      <button
                        type="button"
                        data-testid="football-ref-pass-btn"
                        onClick={() => handleRefereePass('alternate')}
                        className="px-1.5 py-0.5 rounded bg-amber-500/90 hover:bg-amber-400 text-slate-950 text-[9px] font-black cursor-pointer"
                        title="Referee Pass Ball [B]"
                      >
                        Ref Pass [B]
                      </button>
                      <button
                        type="button"
                        data-testid="football-ref-pass-b-btn"
                        onClick={() => handleRefereePass('B')}
                        className="px-1.5 py-0.5 rounded bg-rose-600/85 hover:bg-rose-500 text-white text-[9px] font-black cursor-pointer"
                        title="Referee Pass to Team B"
                      >
                        Ref→B
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1" />
              )}

              {/* Top-Right Compact Match Controls */}
              <div className="pointer-events-auto shrink-0 flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  data-testid="football-fullscreen-btn"
                  onClick={toggleMatchFullscreen}
                  className="p-1.5 sm:p-2 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCameraMode((prev) =>
                      prev === 'broadcast' ? 'action' : prev === 'action' ? 'dynamic' : 'broadcast'
                    )
                  }
                  className="p-1.5 sm:p-2 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title="Switch Camera Angle [C]"
                >
                  <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    setGameAudioMuted(next);
                  }}
                  className="p-1.5 sm:p-2 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title="Toggle Audio [M]"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className="p-1.5 sm:p-2 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title="Pause Match [P]"
                >
                  {isPaused ? (
                    <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                  ) : (
                    <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="football-exit-match-btn"
                  onClick={exitMatchToLobby}
                  className="px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-[10px] sm:text-[11px] font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Exit
                </button>
              </div>
            </div>

            {/* Brief Match Intro Banner */}
            {showIntroBanner && (
              <div className="absolute inset-x-0 top-24 z-20 flex justify-center pointer-events-none">
                <div className="px-6 py-2.5 rounded-2xl bg-emerald-950/95 border border-emerald-400/60 text-center shadow-2xl">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                    NEXORA 3D STADIUM • {format}
                  </p>
                  <p className="text-base font-black text-white">KICK OFF!</p>
                </div>
              </div>
            )}

            {/* Half-Time / Foul / Offside / Throw-In / Corner / Goal Kick Badge */}
            {(hud?.phase === 'restart_pause' || hud?.phase === 'halftime') && hud.restartLabel && (
              <div className="absolute inset-x-0 top-24 z-20 flex justify-center pointer-events-none">
                <div
                  className={`px-6 py-2 rounded-2xl border text-xs sm:text-sm font-black tracking-wider shadow-xl ${
                    hud.phase === 'halftime'
                      ? 'bg-indigo-950/95 border-indigo-400/70 text-indigo-200'
                      : hud.restartLabel.includes('FOUL') || hud.restartLabel.includes('OFFSIDE')
                      ? 'bg-rose-950/95 border-rose-400/70 text-rose-200'
                      : 'bg-slate-950/95 border-amber-400/60 text-amber-300'
                  }`}
                >
                  {hud.restartLabel}
                </div>
              </div>
            )}

            {/* Referee Pass Banner */}
            {hud?.refereeAnnouncement && hud.phase === 'playing' && (
              <div
                data-testid="football-referee-banner"
                className="absolute inset-x-0 top-24 z-20 flex justify-center pointer-events-none"
              >
                <div className="px-4 py-1.5 rounded-2xl bg-slate-950/95 border border-amber-400/65 text-xs font-black text-amber-300 shadow-lg">
                  {hud.refereeAnnouncement}
                </div>
              </div>
            )}

            {/* Goal Celebration Banner */}
            {hud?.phase === 'goal_celebration' && (
              <div
                data-testid="football-goal-banner"
                className="absolute inset-x-0 top-24 z-30 flex justify-center pointer-events-none"
              >
                <div className="px-8 py-4 rounded-3xl bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950 shadow-2xl border-2 border-white text-center animate-bounce">
                  <p className="text-3xl sm:text-4xl font-black tracking-tight">GOAL!</p>
                  <p className="text-xs sm:text-sm font-extrabold uppercase">
                    {hud.lastScorerName} • {hud.scoreA} – {hud.scoreB}
                  </p>
                </div>
              </div>
            )}

            {/* Mobile & Touch Controls Overlay (Left Joystick + Right Action Cluster) */}
            {showTouchControls && hud?.phase !== 'fulltime' && !isPaused && (
              <>
                {/* Left Side: Responsive Virtual Analog Joystick */}
                <div
                  data-testid="football-touch-joystick"
                  onPointerDown={handleJoystickDown}
                  onPointerMove={handleJoystickMove}
                  onPointerUp={handleJoystickUp}
                  onPointerCancel={handleJoystickUp}
                  className="absolute bottom-3 sm:bottom-5 left-2.5 sm:left-5 z-20 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-slate-950/70 border-2 border-white/25 touch-none flex items-center justify-center"
                >
                  <div
                    className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 shadow-lg transition-transform duration-75 ${
                      joystickUi.active
                        ? 'bg-emerald-400/90 border-white'
                        : 'bg-white/25 border-white/60'
                    }`}
                    style={{
                      transform: `translate(${joystickUi.x * 26}px, ${joystickUi.y * 26}px)`,
                    }}
                  />
                </div>

                {/* Right Side: Action Buttons (PASS, SHOOT, SPRINT, THROUGH, TACKLE, SWITCH) */}
                <div
                  data-testid="football-touch-buttons"
                  className="absolute bottom-3 sm:bottom-4 right-2.5 sm:right-4 z-20 grid grid-cols-3 gap-1.5 sm:gap-2 touch-none"
                >
                  <button
                    type="button"
                    onPointerDown={() => {
                      touchSprintRef.current = true;
                    }}
                    onPointerUp={() => {
                      touchSprintRef.current = false;
                    }}
                    onPointerLeave={() => {
                      touchSprintRef.current = false;
                    }}
                    className="min-w-[54px] sm:min-w-[66px] min-h-[44px] sm:min-h-[48px] px-2 sm:px-2.5 py-1.5 rounded-2xl bg-indigo-600/90 active:scale-95 border border-white/30 text-white text-[10px] sm:text-[11px] font-black shadow-lg"
                  >
                    SPRINT
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      inputP1Ref.current.throughPressed = true;
                    }}
                    className="min-w-[54px] sm:min-w-[66px] min-h-[44px] sm:min-h-[48px] px-2 sm:px-2.5 py-1.5 rounded-2xl bg-cyan-600/90 active:scale-95 border border-white/30 text-white text-[10px] sm:text-[11px] font-black shadow-lg"
                  >
                    THROUGH
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      inputP1Ref.current.switchPressed = true;
                    }}
                    className="min-w-[54px] sm:min-w-[66px] min-h-[44px] sm:min-h-[48px] px-2 sm:px-2.5 py-1.5 rounded-2xl bg-slate-800/90 active:scale-95 border border-white/30 text-white text-[10px] sm:text-[11px] font-black shadow-lg"
                  >
                    SWITCH
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      inputP1Ref.current.tacklePressed = true;
                    }}
                    className="min-w-[54px] sm:min-w-[66px] min-h-[44px] sm:min-h-[48px] px-2 sm:px-2.5 py-1.5 rounded-2xl bg-amber-600/90 active:scale-95 border border-white/30 text-white text-[10px] sm:text-[11px] font-black shadow-lg"
                  >
                    TACKLE
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      inputP1Ref.current.passPressed = true;
                    }}
                    className="min-w-[54px] sm:min-w-[66px] min-h-[44px] sm:min-h-[48px] px-2 sm:px-2.5 py-1.5 rounded-2xl bg-emerald-600/90 active:scale-95 border border-white/30 text-white text-[10px] sm:text-[11px] font-black shadow-lg"
                  >
                    PASS
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      shootHoldStartedRef.current = performance.now();
                      inputP1Ref.current.shootHeld = true;
                    }}
                    onPointerUp={() => {
                      const ms =
                        shootHoldStartedRef.current !== null
                          ? performance.now() - shootHoldStartedRef.current
                          : 140;
                      shootHoldStartedRef.current = null;
                      inputP1Ref.current.shootHeld = false;
                      inputP1Ref.current.shootReleased = true;
                      inputP1Ref.current.shootChargeRatio = Math.min(1, Math.max(0.25, ms / 700));
                    }}
                    className="min-w-[54px] sm:min-w-[66px] min-h-[44px] sm:min-h-[48px] px-2 sm:px-2.5 py-1.5 rounded-2xl bg-rose-600/90 active:scale-95 border border-white/30 text-white text-[10px] sm:text-[11px] font-black shadow-lg"
                  >
                    SHOOT
                  </button>
                </div>
              </>
            )}

            {/* Pause Overlay */}
            {isPaused && hud?.phase !== 'fulltime' && (
              <div className="absolute inset-0 z-30 bg-slate-950/85 flex items-center justify-center p-4">
                <div className="w-full max-w-sm p-6 rounded-3xl bg-slate-900 border border-slate-700 text-center space-y-4">
                  <h3 className="text-xl font-black text-white">Match Paused</h3>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPaused(false)}
                      className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm cursor-pointer"
                    >
                      Resume Match
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartMatchInstance()}
                      className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
                    >
                      Restart Match
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          (window.screen as any)?.orientation?.unlock?.();
                        } catch {}
                        setScreen('lobby');
                      }}
                      className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm cursor-pointer"
                    >
                      Return to Lobby
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Full-Time Match Summary & Rewards Overlay */}
            {hud?.phase === 'fulltime' && (
              <div className="absolute inset-0 z-30 bg-slate-950/90 flex items-center justify-center p-4">
                <div className="w-full max-w-md p-6 rounded-3xl bg-slate-900 border border-emerald-500/40 text-center space-y-4 shadow-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black">
                    <Trophy className="w-4 h-4" />
                    <span>FULL TIME</span>
                  </div>

                  <h3 className="text-2xl font-black text-white">
                    {hud.scoreA > hud.scoreB
                      ? `${hud.teamAName} Wins!`
                      : hud.scoreA < hud.scoreB
                      ? `${hud.teamBName} Wins!`
                      : 'Draw Match!'}
                  </h3>

                  <div className="py-3 px-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-around">
                    <div>
                      <p className="text-[11px] font-bold text-slate-400">{hud.teamAName}</p>
                      <p className="text-3xl font-black text-white">{hud.scoreA}</p>
                    </div>
                    <span className="text-slate-600 font-black">VS</span>
                    <div>
                      <p className="text-[11px] font-bold text-slate-400">{hud.teamBName}</p>
                      <p className="text-3xl font-black text-white">{hud.scoreB}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <p className="text-slate-400 text-[10px]">Shots</p>
                      <p className="font-black text-white">
                        {hud.stats.teamAShots} – {hud.stats.teamBShots}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <p className="text-slate-400 text-[10px]">Passes</p>
                      <p className="font-black text-white">
                        {hud.stats.teamAPasses} – {hud.stats.teamBPasses}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <p className="text-slate-400 text-[10px]">Tackles</p>
                      <p className="font-black text-white">
                        {hud.stats.teamATackles} – {hud.stats.teamBTackles}
                      </p>
                    </div>
                  </div>

                  {rewardResult && (
                    <div className="p-3 rounded-2xl bg-amber-950/40 border border-amber-500/40 flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>{rewardResult.description}</span>
                      </span>
                      <span className="font-black text-amber-300 flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5" />
                        +{rewardResult.coinsEarned} C • +{rewardResult.xpEarned} XP
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartMatchInstance()}
                      className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {mode === 'tournament' &&
                        (tournamentRound === 'SF' || tournamentRound === 'FINAL')
                          ? `Play ${tournamentRound}`
                          : 'Play Rematch'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          (window.screen as any)?.orientation?.unlock?.();
                        } catch {}
                        setScreen('lobby');
                      }}
                      className="flex-1 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Lobby &amp; Modes
                    </button>
                  </div>
                </div>
              </div>
            )}
            </div>

            {/* Mobile Portrait Rotation Prompt (non-blocking fallback available) */}
            {isPortraitMobile && !rotateBypassed && (
              <div
                data-testid="football-rotate-landscape-prompt"
                className="absolute inset-0 z-40 bg-slate-950/92 flex items-center justify-center p-5"
              >
                <div className="max-w-xs w-full rounded-3xl bg-slate-900 border border-emerald-500/40 p-6 text-center space-y-4 shadow-2xl">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center mx-auto">
                    <Smartphone className="w-6 h-6 rotate-90" />
                    <RotateCw className="w-4 h-4 -ml-1 animate-spin" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-black text-white">
                      Rotate Device to Landscape Mode
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      NEXORA 3D Football plays in full 16:9 horizontal stadium view. Rotate your phone sideways for wide pitch visibility and ergonomic thumb controls.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      data-testid="football-rotate-continue-btn"
                      onClick={() => setRotateBypassed(true)}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Continue in Current View
                    </button>
                    <button
                      type="button"
                      onClick={exitMatchToLobby}
                      className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Back to Lobby
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
