import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Zap,
  X,
  Trophy,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  ArrowUp,
  ArrowDown,
  Shield,
  Magnet,
  Sparkles,
  Rocket,
  Coins,
  Bot,
  Calendar,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  RUNNER_GROUND_Y,
  RUNNER_SLIDE_H,
  RUNNER_SLIDE_W,
  RUNNER_STAGE_H,
  RUNNER_STAGE_W,
  RUNNER_STAND_H,
  RUNNER_STAND_W,
  RunnerMode,
  RunnerState,
  createInitialRunnerState,
  stepRunnerSimulation,
  triggerRunnerJump,
  triggerRunnerSlide,
} from '../../utils/runnerEngine';
import {
  RunnerScoreEntry,
  saveRunnerHighScore,
  subscribeRunnerLeaderboard,
} from '../../services/runnerService';
import {
  isGameAudioMuted,
  playRunnerCoinSound,
  playRunnerGameOverSound,
  playRunnerJumpSound,
  playRunnerPowerupSound,
  playRunnerSlideSound,
  setGameAudioMuted,
} from '../../utils/gameAudio';

interface RunnerGameModalProps {
  onClose: () => void;
}

export const RunnerGameModal: React.FC<RunnerGameModalProps> = ({ onClose }) => {
  const { user, isAuthenticated, claimGamingReward } = useApp();
  const uid = user.uid || user.id || 'guest_runner';
  const userAvatarKey = user.equippedRewards?.avatarKey;
  const todayKey = new Date().toISOString().slice(0, 10);

  const [mode, setMode] = useState<RunnerMode>('classic');
  const [runnerState, setRunnerState] = useState<RunnerState>(() =>
    createInitialRunnerState('classic', todayKey)
  );
  const [leaderboard, setLeaderboard] = useState<RunnerScoreEntry[]>([]);
  const [bestLocalScore, setBestLocalScore] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    return Number(window.localStorage.getItem('nexora_runner_best') || 0);
  });
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isGameAudioMuted());
  const [earnedBanner, setEarnedBanner] = useState<{ xp: number; coins: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<RunnerState>(runnerState);
  const animRef = useRef<number | null>(null);
  const rewardClaimedRunRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    stateRef.current = runnerState;
  }, [runnerState]);

  // Sync document.body.dataset.state for crisp game lifecycle tracking
  useEffect(() => {
    document.body.dataset.state = runnerState.status;
    return () => {
      delete document.body.dataset.state;
    };
  }, [runnerState.status]);

  useEffect(() => {
    const unsub = subscribeRunnerLeaderboard(setLeaderboard);
    return () => unsub();
  }, []);

  const drawCanvas = useCallback((st: RunnerState) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = RUNNER_STAGE_W;
    const H = RUNNER_STAGE_H;
    const GY = RUNNER_GROUND_Y;

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#040714');
    sky.addColorStop(0.55, '#0f172a');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Subtle parallax stars & skyline silhouettes
    const scroll1 = (st.distanceMeters * 6) % W;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 79 - scroll1 * 0.35) % W + W) % W;
      const sy = 28 + ((i * 47) % 165);
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }

    const bScroll = (st.distanceMeters * 14) % 180;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    for (let i = -1; i < 7; i++) {
      const bx = i * 180 - bScroll;
      const bh = 70 + ((i + 3) % 3) * 34;
      ctx.fillRect(bx, GY - bh, 120, bh);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.fillRect(bx + 14, GY - bh + 14, 14, 14);
      ctx.fillRect(bx + 42, GY - bh + 14, 14, 14);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    }

    // Track ground + neon grid
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, GY, W, H - GY);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, GY);
    ctx.lineTo(W, GY);
    ctx.stroke();

    const gScroll = (st.distanceMeters * 28) % 64;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.18)';
    ctx.lineWidth = 1.5;
    for (let gx = -gScroll; gx < W; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, GY + 2);
      ctx.lineTo(gx - 28, H);
      ctx.stroke();
    }

    // Collectibles & Power-ups
    st.collectibles.forEach((col) => {
      if (col.collected) return;
      if (col.kind === 'coin') {
        const pulse = 1 + Math.sin(st.elapsedSec * 9 + col.id) * 0.08;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(col.x, col.y, col.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#854d0e';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', col.x, col.y + 0.5);
      } else {
        const colors: Record<string, string> = {
          magnet: '#f43f5e',
          shield: '#38bdf8',
          double_coins: '#a855f7',
          jet: '#f97316',
        };
        const labels: Record<string, string> = {
          magnet: 'M',
          shield: 'S',
          double_coins: '2X',
          jet: 'JET',
        };
        ctx.fillStyle = colors[col.kind] || '#22d3ee';
        ctx.beginPath();
        ctx.arc(col.x, col.y, col.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[col.kind] || 'P', col.x, col.y + 0.5);
      }
    });

    // Obstacles
    st.obstacles.forEach((obs) => {
      if (obs.kind === 'low_barrier') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.fillStyle = '#fca5a5';
        ctx.fillRect(obs.x + 4, obs.y + 6, obs.width - 8, 6);
      } else if (obs.kind === 'spike_hurdle') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(obs.x, obs.y + obs.height);
        ctx.lineTo(obs.x + obs.width * 0.25, obs.y);
        ctx.lineTo(obs.x + obs.width * 0.5, obs.y + obs.height);
        ctx.lineTo(obs.x + obs.width * 0.75, obs.y);
        ctx.lineTo(obs.x + obs.width, obs.y + obs.height);
        ctx.closePath();
        ctx.fill();
      } else {
        // High overhead drone (must Slide underneath!)
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        ctx.strokeStyle = '#fbcfe8';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
        ctx.fillStyle = '#fdf2f8';
        ctx.font = 'bold 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('DRONE', obs.x + obs.width / 2, obs.y + obs.height / 2 + 3);
      }
    });

    // Computer Ghost Bot (in bot_race mode)
    if (st.mode === 'bot_race') {
      const leadPx = (st.botDistanceMeters - st.distanceMeters) * 16;
      const botDrawX = Math.max(30, Math.min(W - 40, st.playerX + leadPx));
      const botBob = Math.abs(Math.sin(st.elapsedSec * 12)) * 4;
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(botDrawX - 18, GY - 58 - botBob, 36, 58);
      ctx.fillStyle = '#f5d0fe';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOT GHOST', botDrawX, GY - 66 - botBob);
      ctx.restore();
    }

    // Player Character
    const isSliding = st.slideTimerSec > 0 && st.isGrounded;
    const pw = isSliding ? RUNNER_SLIDE_W : RUNNER_STAND_W;
    const ph = isSliding ? RUNNER_SLIDE_H : RUNNER_STAND_H;
    const px = st.playerX - pw / 2;
    const py = st.playerY - ph;

    // Jetpack flame trail
    if (st.jetTimerSec > 0) {
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(px, py + ph * 0.5);
      ctx.lineTo(px - 26, py + ph * 0.65);
      ctx.lineTo(px, py + ph * 0.85);
      ctx.closePath();
      ctx.fill();
    }

    // Body + visor
    ctx.fillStyle = st.jetTimerSec > 0 ? '#fb923c' : '#06b6d4';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);

    // Visor eye
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(px + pw - 14, py + 8, 10, 7);

    // Animated running legs when grounded & not sliding
    if (st.isGrounded && !isSliding) {
      const stride = Math.sin(st.elapsedSec * 18) * 7;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(px + 6 + stride, st.playerY - 10, 10, 10);
      ctx.fillRect(px + pw - 16 - stride, st.playerY - 10, 10, 10);
    }

    // Active Shield bubble
    if (st.shieldActive) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(st.playerX, st.playerY - ph / 2, Math.max(pw, ph) * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, []);

  // Draw current state on initial render / mode change
  useEffect(() => {
    drawCanvas(runnerState);
  }, [drawCanvas, runnerState]);

  const handleRunFinished = useCallback(
    (finalState: RunnerState) => {
      playRunnerGameOverSound();
      if (finalState.score > bestLocalScore) {
        setBestLocalScore(finalState.score);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('nexora_runner_best', String(finalState.score));
        }
      }
      if (isAuthenticated && user.uid) {
        saveRunnerHighScore({
          uid: user.uid,
          name: user.name || 'Scholar',
          avatarKey: userAvatarKey,
          score: finalState.score,
          distanceMeters: finalState.distanceMeters,
          coins: finalState.coinsCollected,
          mode: finalState.mode,
        }).catch(() => {});
      }

      const runToken = ++rewardClaimedRunRef.current;
      const beatBot =
        finalState.mode === 'bot_race' && finalState.distanceMeters > finalState.botDistanceMeters;
      const achId = beatBot
        ? 'runner_bot_beater'
        : finalState.distanceMeters >= 500
        ? 'runner_500m'
        : undefined;

      claimGamingReward(
        {
          game: 'runner',
          mode: finalState.mode,
          score: finalState.score,
          distanceMeters: Math.round(finalState.distanceMeters),
          coinsCollected: finalState.coinsCollected,
          maxCombo: finalState.maxCombo,
          completedChallenge: finalState.challengeCompleted,
          beatBot,
          durationSec: Math.max(4, Math.round(finalState.elapsedSec)),
        },
        `runner_${runToken}_${Date.now()}`,
        achId
      )
        .then((res) => {
          if (res.xpEarned > 0 || res.coinsEarned > 0) {
            setEarnedBanner({ xp: res.xpEarned, coins: res.coinsEarned });
          }
        })
        .catch(() => {});
    },
    [bestLocalScore, claimGamingReward, isAuthenticated, user.name, user.uid, userAvatarKey]
  );

  // Main requestAnimationFrame loop while playing
  useEffect(() => {
    if (runnerState.status !== 'playing') return;

    let lastTs: number | null = null;
    const tick = (now: number) => {
      const dt = lastTs === null ? 1 / 60 : Math.min(0.045, (now - lastTs) / 1000);
      lastTs = now;

      const res = stepRunnerSimulation(stateRef.current, dt);
      stateRef.current = res.state;
      setRunnerState(res.state);
      drawCanvas(res.state);

      if (res.coinsPickedNow > 0) playRunnerCoinSound();
      if (res.powerupPickedNow) playRunnerPowerupSound();
      if (res.crashedNow) {
        animRef.current = null;
        handleRunFinished(res.state);
        return;
      }

      animRef.current = requestAnimationFrame(tick);
    };

    animRef.current = requestAnimationFrame(tick);
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, [drawCanvas, handleRunFinished, runnerState.status]);

  const startNewRun = useCallback(
    (selectedMode: RunnerMode = mode) => {
      setEarnedBanner(null);
      const fresh: RunnerState = {
        ...createInitialRunnerState(selectedMode, todayKey),
        status: 'playing',
      };
      stateRef.current = fresh;
      setRunnerState(fresh);
    },
    [mode, todayKey]
  );

  const handleJump = useCallback(() => {
    if (stateRef.current.status !== 'playing') return;
    const prevRem = stateRef.current.jumpsRemaining;
    const next = triggerRunnerJump(stateRef.current);
    if (next.jumpsRemaining < prevRem) {
      stateRef.current = next;
      setRunnerState(next);
      playRunnerJumpSound();
    }
  }, []);

  const handleSlide = useCallback(() => {
    if (stateRef.current.status !== 'playing') return;
    const next = triggerRunnerSlide(stateRef.current);
    stateRef.current = next;
    setRunnerState(next);
    playRunnerSlideSound();
  }, []);

  // Keyboard controls (Space / W / ArrowUp = Jump, S / ArrowDown = Slide)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (stateRef.current.status !== 'playing') {
          startNewRun();
        } else {
          handleJump();
        }
      } else if (e.code === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleSlide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleJump, handleSlide, startNewRun]);

  return (
    <div
      data-testid="runner-game-modal"
      className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-1.5 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-5xl bg-slate-900 text-slate-100 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[97vh]">
        {/* Header */}
        <header className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-lg">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                NEXORA Neon Endless Runner
              </h2>
              <p className="text-[11px] text-slate-400">
                Jump, Double-Jump &amp; Slide • Power-Ups • Daily Challenge &amp; Bot Race
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMuted(next);
                setGameAudioMuted(next);
              }}
              aria-label={soundMuted ? 'Unmute Runner sounds' : 'Mute Runner sounds'}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Endless Runner"
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/20 text-slate-300 hover:text-rose-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4">
          {/* Mode Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'classic', label: 'Classic Sprint', icon: Zap },
                  { id: 'daily_challenge', label: 'Daily Challenge', icon: Calendar },
                  { id: 'bot_race', label: 'Bot Ghost Race', icon: Bot },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`runner-mode-${m.id}`}
                    disabled={runnerState.status === 'playing'}
                    onClick={() => {
                      setMode(m.id);
                      const fresh = createInitialRunnerState(m.id, todayKey);
                      stateRef.current = fresh;
                      setRunnerState(fresh);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 text-amber-300">
                Best Score: {bestLocalScore}
              </span>
            </div>
          </div>

          {/* Live HUD Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Score</p>
              <p data-testid="runner-hud-score" className="text-lg font-black text-white tabular-nums">
                {runnerState.score}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Distance</p>
              <p data-testid="runner-hud-distance" className="text-lg font-black text-cyan-300 tabular-nums">
                {Math.round(runnerState.distanceMeters)} m
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Coins</p>
              <p className="text-lg font-black text-amber-300 tabular-nums flex items-center gap-1">
                <Coins className="w-4 h-4" />
                {runnerState.coinsCollected}
                {runnerState.doubleCoinsTimerSec > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-600 text-white">2X</span>
                )}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] font-bold text-slate-400 uppercase">
                {mode === 'bot_race' ? 'Bot Ghost' : mode === 'daily_challenge' ? 'Challenge Goal' : 'Power-Ups'}
              </p>
              <div className="flex items-center gap-1.5 mt-1 text-xs font-extrabold">
                {mode === 'bot_race' ? (
                  <span className="text-fuchsia-300 tabular-nums">
                    {Math.round(runnerState.botDistanceMeters)} m
                  </span>
                ) : mode === 'daily_challenge' ? (
                  <span className={runnerState.challengeCompleted ? 'text-emerald-400' : 'text-indigo-300'}>
                    {runnerState.challengeCompleted
                      ? 'COMPLETED!'
                      : `${runnerState.dailyChallenge.targetDistanceM}m / ${runnerState.dailyChallenge.targetCoins}c`}
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {runnerState.shieldActive && <Shield className="w-4 h-4 text-sky-400" />}
                    {runnerState.magnetTimerSec > 0 && <Magnet className="w-4 h-4 text-rose-400" />}
                    {runnerState.jetTimerSec > 0 && <Rocket className="w-4 h-4 text-orange-400" />}
                    {runnerState.doubleCoinsTimerSec > 0 && <Sparkles className="w-4 h-4 text-purple-400" />}
                    {!runnerState.shieldActive &&
                      runnerState.magnetTimerSec <= 0 &&
                      runnerState.jetTimerSec <= 0 &&
                      runnerState.doubleCoinsTimerSec <= 0 && (
                        <span className="text-slate-500">Combo ×{runnerState.combo}</span>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Main 2D Canvas Stage (NO backdrop-blur on active game viewport) */}
          <div
            className="relative w-full aspect-[900/420] rounded-2xl overflow-hidden border-2 border-cyan-500/40 bg-slate-950 shadow-2xl select-none"
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartYRef.current === null) return;
              const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
              const dy = endY - touchStartYRef.current;
              touchStartYRef.current = null;
              if (dy > 28) {
                handleSlide();
              } else {
                handleJump();
              }
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="runner-board-canvas"
              width={RUNNER_STAGE_W}
              height={RUNNER_STAGE_H}
              className="w-full h-full block"
            />

            {/* Title / Game Over Overlay */}
            {runnerState.status !== 'playing' && (
              <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center p-4 text-center space-y-3">
                {runnerState.status === 'gameover' ? (
                  <>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span>Run Complete!</span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-white">
                      Score: {runnerState.score} • {Math.round(runnerState.distanceMeters)}m
                    </h3>
                    {runnerState.mode === 'bot_race' && (
                      <p className="text-xs font-bold text-fuchsia-300">
                        {runnerState.distanceMeters >= runnerState.botDistanceMeters
                          ? `You beat the Computer Ghost (${Math.round(runnerState.botDistanceMeters)}m)!`
                          : `Computer Ghost finished ahead (${Math.round(runnerState.botDistanceMeters)}m). Try again!`}
                      </p>
                    )}
                    {earnedBanner && (
                      <p className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-200 text-xs font-black">
                        +{earnedBanner.coins} Coins • +{earnedBanner.xp} XP Earned!
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h3 className="text-xl sm:text-2xl font-black text-white">
                      {mode === 'daily_challenge'
                        ? `Daily Challenge: ${runnerState.dailyChallenge.title}`
                        : mode === 'bot_race'
                        ? 'Race the Computer Ghost Sprinter!'
                        : 'Ready to Sprint the Neon Skyline?'}
                    </h3>
                    <p className="text-xs text-slate-300 max-w-md">
                      Jump/Double-Jump (`Space` / `↑` / `W`) over barriers &amp; Slide (`↓` / `S`) under red drones.
                    </p>
                  </>
                )}

                <button
                  type="button"
                  data-testid="runner-start-btn"
                  onClick={() => startNewRun(mode)}
                  className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:opacity-95 text-white text-sm font-black shadow-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  {runnerState.status === 'gameover' ? (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      <span>Play Again</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Start Sprint</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Mobile & Touch Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="runner-jump-btn"
              onClick={() => (runnerState.status === 'playing' ? handleJump() : startNewRun(mode))}
              className="py-3 rounded-2xl bg-cyan-600 hover:bg-cyan-500 active:scale-95 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowUp className="w-5 h-5" />
              <span>Jump / Double-Jump</span>
            </button>
            <button
              type="button"
              data-testid="runner-slide-btn"
              onClick={handleSlide}
              className="py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowDown className="w-5 h-5" />
              <span>Slide / Drop</span>
            </button>
          </div>

          {/* High Score Leaderboard */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Global Runner High Score Leaderboard</span>
            </h4>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-slate-500">
                Complete a run to set the top score on the NEXORA Runner Leaderboard!
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {leaderboard.slice(0, 8).map((entry, idx) => (
                  <div
                    key={entry.uid}
                    className={`p-2 rounded-xl border flex items-center justify-between text-xs ${
                      entry.uid === uid
                        ? 'bg-cyan-950/40 border-cyan-500/40'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <span className="font-bold truncate">
                      #{idx + 1} {entry.name}
                    </span>
                    <span className="font-mono font-black text-amber-300 shrink-0">
                      {entry.score} ({entry.distanceMeters}m)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
