/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Crown,
  Flag,
  Target,
  Play,
  Sparkles,
  BellRing,
  CheckCircle2,
  RotateCcw,
  Zap,
  Coins,
  Award,
  Trophy,
  Grid3X3,
  Dices,
  LayoutGrid,
  Brain,
  Calculator,
} from 'lucide-react';
import { ChessArenaView } from './ChessArenaView';
import { CarromGameModal } from '../gaming/CarromGameModal';
import { RacingGameModal } from '../gaming/RacingGameModal';
import { RunnerGameModal } from '../gaming/RunnerGameModal';
import { Football3DModal } from '../gaming/Football3DModal';
import {
  ArcadeMiniGamesModal,
  type MiniArcadeGameId,
} from '../gaming/ArcadeMiniGamesModal';
import { useApp } from '../../context/AppContext';
import { GAMING_ACHIEVEMENTS, getDailyGamingMissions } from '../../utils/gamingRewards';

type ActiveGameMode = 'hub' | 'chess' | 'carrom' | 'racing' | 'runner';

export const GamingZoneView: React.FC = () => {
  const {
    user,
    activeChessRoomId,
    activeCarromRoomId,
    setActiveCarromRoomId,
    activeRacingRoomId,
    setActiveRacingRoomId,
    activeFootballRoomId,
    setActiveFootballRoomId,
    pendingChessInvites,
    pendingRacingInvites,
    pendingCarromInvites,
    pendingFootballInvites,
    openChessRoom,
  } = useApp();

  const [activeGame, setActiveGame] = useState<ActiveGameMode>('hub');
  const [showCarromModal, setShowCarromModal] = useState(false);
  const [showRacingModal, setShowRacingModal] = useState(false);
  const [showRunnerModal, setShowRunnerModal] = useState(false);
  const [showFootballModal, setShowFootballModal] = useState(false);
  const [activeMiniArcadeGame, setActiveMiniArcadeGame] = useState<MiniArcadeGameId | null>(null);
  const [savedRooms, setSavedRooms] = useState<{
    chess?: string | null;
    racing?: string | null;
    carrom?: string | null;
    football?: string | null;
  }>({});

  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyMissions = getDailyGamingMissions(todayKey);
  const unlockedAchievements = user.gamingStats?.unlockedAchievements || [];
  const gamingStats = user.gamingStats;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setSavedRooms({
      chess: window.localStorage.getItem('nexora_last_chess_room'),
      racing: window.localStorage.getItem('nexora_last_racing_room'),
      carrom: window.localStorage.getItem('nexora_last_carrom_room'),
      football: window.localStorage.getItem('nexora_last_football_room'),
    });
  }, [activeGame, showCarromModal, showRacingModal, showRunnerModal, showFootballModal]);

  useEffect(() => {
    if (activeFootballRoomId) {
      setShowFootballModal(true);
    }
  }, [activeFootballRoomId]);

  useEffect(() => {
    if (activeCarromRoomId) {
      setShowCarromModal(true);
    }
  }, [activeCarromRoomId]);

  useEffect(() => {
    if (activeRacingRoomId) {
      setShowRacingModal(true);
    }
  }, [activeRacingRoomId]);

  useEffect(() => {
    if (activeChessRoomId) {
      setActiveGame('chess');
    }
  }, [activeChessRoomId]);

  if (activeGame === 'chess') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveGame('hub')}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            ← Back to Gaming Zone Hub
          </button>
        </div>
        <ChessArenaView />
      </div>
    );
  }

  const totalPending =
    pendingChessInvites.length +
    pendingRacingInvites.length +
    pendingCarromInvites.length +
    pendingFootballInvites.length;

  return (
    <div className="space-y-6 pb-12">
      {/* Gaming Zone Banner */}
      <section className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 text-white border border-indigo-500/30 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-64 h-64 rounded-full bg-fuchsia-600/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>NEXORA GAMING ZONE • Arcade &amp; Multiplayer Hall</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Gaming Zone &amp; Multiplayer Hall
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Play 3D Mini Football, Grandmaster Chess, Car Racing, Carrom, Endless Runner, Tic-Tac-Toe, Snake &amp; Ladder, Tile Puzzle, STEM Memory, and Math Sprint to earn Coins and XP!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-slate-900/80 border border-amber-400/40 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-400" />
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Coins</p>
                <p data-testid="gaming-wallet-coins" className="text-sm font-black text-amber-300 tabular-nums">
                  {user.coins ?? 0}
                </p>
              </div>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-slate-900/80 border border-indigo-400/40 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-indigo-300" />
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">XP</p>
                <p className="text-sm font-black text-white tabular-nums">{user.xp ?? 0}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Reconnect Banner */}
      {(savedRooms.chess || savedRooms.racing || savedRooms.carrom || savedRooms.football) && (
        <section className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Resume Previous Active Multiplayer Match</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {savedRooms.chess && (
              <button
                type="button"
                onClick={() => openChessRoom(savedRooms.chess!)}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                Reconnect Chess
              </button>
            )}
            {savedRooms.racing && (
              <button
                type="button"
                onClick={() => {
                  setActiveRacingRoomId(savedRooms.racing!);
                  setShowRacingModal(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Reconnect Race
              </button>
            )}
            {savedRooms.carrom && (
              <button
                type="button"
                onClick={() => {
                  setActiveCarromRoomId(savedRooms.carrom!);
                  setShowCarromModal(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
              >
                Reconnect Carrom
              </button>
            )}
            {savedRooms.football && (
              <button
                type="button"
                onClick={() => {
                  setActiveFootballRoomId(savedRooms.football!);
                  setShowFootballModal(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-lime-600 hover:bg-lime-500 text-white text-xs font-bold cursor-pointer"
              >
                Reconnect 3D Football
              </button>
            )}
          </div>
        </section>
      )}

      {/* Pending Game Challenges Across Chess / Car Racing / Carrom */}
      {totalPending > 0 && (
        <section className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/30 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
            <BellRing className="w-4 h-4 animate-bounce" />
            <span>Incoming Multiplayer Challenges ({totalPending})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingChessInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Chess vs {inv.hostName}</p>
                  <p className="text-[11px] text-slate-400">Room {inv.roomCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openChessRoom(inv.id)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Open</span>
                </button>
              </div>
            ))}
            {pendingRacingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Car Race vs {inv.hostName}</p>
                  <p className="text-[11px] text-slate-400">
                    Room {inv.roomCode} • {inv.players.length}/{inv.maxPlayers} Drivers
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveRacingRoomId(inv.id);
                    setShowRacingModal(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Join</span>
                </button>
              </div>
            ))}
            {pendingCarromInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Carrom vs {inv.hostName}</p>
                  <p className="text-[11px] text-slate-400">Room {inv.roomCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCarromRoomId(inv.id);
                    setShowCarromModal(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Join</span>
                </button>
              </div>
            ))}
            {pendingFootballInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">3D Football ({inv.format}) vs {inv.hostName}</p>
                  <p className="text-[11px] text-slate-400">Room {inv.roomCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFootballRoomId(inv.id);
                    setShowFootballModal(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Join</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Game Cards (5 Games Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
        {/* NEXORA 3D Mini Football Featured Card */}
        <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-950/95 via-slate-900 to-lime-950/80 border-2 border-lime-400/50 shadow-lg hover:border-lime-400 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-lime-400/20 text-lime-300 flex items-center justify-center">
                <Trophy className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-lime-400/20 text-lime-300 text-[10px] font-black uppercase tracking-wider border border-lime-400/30">
                3D Arena
              </span>
            </div>
            <h3 className="text-base font-extrabold text-white">
              3D Mini Football
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              True Three.js 3D stadium, animated players, 1v1 to 11v11, Tournaments, Career, Local 2P, Online Rooms &amp; Mobile Touch Controls!
            </p>
          </div>
          <button
            type="button"
            data-testid="play-football-btn"
            onClick={() => setShowFootballModal(true)}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-lime-500 to-emerald-500 text-slate-950 font-black text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play 3D Football</span>
          </button>
        </div>

        {/* Chess Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-indigo-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-500 flex items-center justify-center">
              <Crown className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Grandmaster Chess
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Standard 8x8 chess with multiplayer room codes, AI difficulty levels, clock timers, and live move chat.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-chess-btn"
            onClick={() => setActiveGame('chess')}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Chess Arena</span>
          </button>
        </div>

        {/* 2D Car Racing Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-rose-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-500 flex items-center justify-center">
              <Flag className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              2D Car Racing
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Curved circuit tracks, Solo / AI Bot / Challenge / Time Trial &amp; Multiplayer, Nitro Boost, and realistic engine audio.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-racing-btn"
            onClick={() => setShowRacingModal(true)}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-600 to-orange-500 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Car Racing</span>
          </button>
        </div>

        {/* Carrom Card (2–3 Players Max) */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-cyan-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <Target className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Carrom Board (2–3P)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              4-sided board seating for 2–3 players! Choose your edge, challenge AI bots or friends, or join Public Matchmaking.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-carrom-btn"
            onClick={() => setShowCarromModal(true)}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Carrom Arena</span>
          </button>
        </div>

        {/* Neon Endless Runner Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-emerald-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Neon Endless Runner
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Jump, double-jump &amp; slide past drones! Grab Magnet, Shield, 2× Coins &amp; Jetpack in Classic, Daily Challenge, or Bot Race.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-runner-btn"
            onClick={() => setShowRunnerModal(true)}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-cyan-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Endless Runner</span>
          </button>
        </div>

        {/* Tic-Tac-Toe Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-indigo-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-500 flex items-center justify-center">
              <Grid3X3 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Tic-Tac-Toe Arena
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Challenge Easy/Medium/Unbeatable Minimax AI, Local 2-Player, or create an Online Room Code with friends.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-tictactoe-btn"
            onClick={() => setActiveMiniArcadeGame('tictactoe')}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Tic-Tac-Toe</span>
          </button>
        </div>

        {/* Snake & Ladder Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-amber-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-500 flex items-center justify-center">
              <Dices className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Snake &amp; Ladder
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Classic 10×10 board for 2–4 local players or AI bots. Roll dice, climb ladders, and dodge sneaky snakes!
            </p>
          </div>
          <button
            type="button"
            data-testid="play-snakeladder-btn"
            onClick={() => setActiveMiniArcadeGame('snakeladder')}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Snake &amp; Ladder</span>
          </button>
        </div>

        {/* Sliding Tile Puzzle Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-sky-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/20 text-sky-500 flex items-center justify-center">
              <LayoutGrid className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Sliding Tile Puzzle
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Solve guaranteed-solvable 3×3 (8-Puzzle) and 4×4 (15-Puzzle) logic grids in minimum moves.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-puzzle-btn"
            onClick={() => setActiveMiniArcadeGame('puzzle')}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Tile Puzzle</span>
          </button>
        </div>

        {/* Memory Challenge Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-fuchsia-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-fuchsia-500/20 text-fuchsia-500 flex items-center justify-center">
              <Brain className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Memory Challenge
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Match 6, 8, or 10 STEM physics, chemistry &amp; geometry formula pairs in minimum attempts.
            </p>
          </div>
          <button
            type="button"
            data-testid="play-memory-btn"
            onClick={() => setActiveMiniArcadeGame('memory')}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Memory Match</span>
          </button>
        </div>

        {/* Math Challenge Card */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-teal-500 transition-all flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/20 text-teal-500 flex items-center justify-center">
              <Calculator className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Math Sprint
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              60-second timed arithmetic, ICSE algebra &amp; JEE Sprint calculations with combo multipliers!
            </p>
          </div>
          <button
            type="button"
            data-testid="play-math-challenge-btn"
            onClick={() => setActiveMiniArcadeGame('math_challenge')}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white font-extrabold text-xs shadow-md hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Play Math Sprint</span>
          </button>
        </div>
      </div>

      {/* Daily Missions & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Daily Gaming Missions ({todayKey})</span>
          </h3>
          <div className="space-y-2.5">
            {dailyMissions.map((m) => {
              const progress =
                m.game === 'racing'
                  ? gamingStats?.racingWins ?? 0
                  : m.game === 'carrom'
                  ? gamingStats?.carromWins ?? 0
                  : m.game === 'football'
                  ? gamingStats?.footballGoals ?? 0
                  : gamingStats?.runnerBestDistance ?? 0;
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">{m.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] font-black text-amber-600 dark:text-amber-300">
                      +{m.rewardCoins} Coins • +{m.rewardXp} XP
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">
                      Career: {progress}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-500" />
            <span>Gaming Achievements ({unlockedAchievements.length}/{GAMING_ACHIEVEMENTS.length})</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {GAMING_ACHIEVEMENTS.map((ach) => {
              const unlocked = unlockedAchievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`p-3 rounded-2xl border ${
                    unlocked
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700/50'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {ach.title}
                    </p>
                    {unlocked && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {ach.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {showRacingModal && (
        <RacingGameModal
          initialRoomId={activeRacingRoomId}
          onClose={() => {
            setShowRacingModal(false);
            setActiveRacingRoomId(null);
          }}
        />
      )}

      {showCarromModal && (
        <CarromGameModal
          initialRoomId={activeCarromRoomId}
          onClose={() => {
            setShowCarromModal(false);
            setActiveCarromRoomId(null);
          }}
        />
      )}

      {showRunnerModal && (
        <RunnerGameModal
          onClose={() => {
            setShowRunnerModal(false);
          }}
        />
      )}

      {showFootballModal && (
        <Football3DModal
          initialRoomId={activeFootballRoomId}
          onClose={() => {
            setShowFootballModal(false);
            setActiveFootballRoomId(null);
          }}
        />
      )}

      {activeMiniArcadeGame && (
        <ArcadeMiniGamesModal
          initialGame={activeMiniArcadeGame}
          onClose={() => setActiveMiniArcadeGame(null)}
        />
      )}
    </div>
  );
};
