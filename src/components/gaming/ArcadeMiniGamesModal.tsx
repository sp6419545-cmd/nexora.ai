import React, { useEffect, useState } from 'react';
import {
  Brain,
  Calculator,
  Dices,
  Grid3X3,
  LayoutGrid,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  canSlideTile,
  createMemoryDeck,
  evaluateTttBoard,
  generateMathChallengeQuestion,
  generateSolvableSlidingPuzzle,
  isSlidingPuzzleSolved,
  pickTttAiMove,
  slideTileMove,
  SNAKES_AND_LADDERS_MAP,
  stepSnakeLadderTurn,
  type MathChallengeQuestion,
  type MathChallengeTier,
  type MemoryCardItem,
  type TttCell,
  type TttDifficulty,
} from '../../utils/miniGamesEngine';
import {
  createTicTacToeRoom,
  joinTicTacToeRoomByCode,
  makeTicTacToeRoomMove,
  resetTicTacToeRoomBoard,
  subscribeTicTacToeRoom,
  type TicTacToeRoomRecord,
} from '../../services/ticTacToeService';

export type MiniArcadeGameId =
  | 'tictactoe'
  | 'snakeladder'
  | 'puzzle'
  | 'memory'
  | 'math_challenge';

interface ArcadeMiniGamesModalProps {
  initialGame: MiniArcadeGameId;
  onClose: () => void;
}

export const ArcadeMiniGamesModal: React.FC<ArcadeMiniGamesModalProps> = ({
  initialGame,
  onClose,
}) => {
  const { user, isAuthenticated, claimGamingReward } = useApp();
  const uid = user.uid || user.id || 'guest_player';
  const [game, setGame] = useState<MiniArcadeGameId>(initialGame);
  const [rewardMsg, setRewardMsg] = useState<string | null>(null);

  // -------------------------------------------------------------------------
  // 1. TIC-TAC-TOE STATE
  // -------------------------------------------------------------------------
  const [tttMode, setTttMode] = useState<'ai' | 'local' | 'online'>('ai');
  const [tttDiff, setTttDiff] = useState<TttDifficulty>('medium');
  const [tttBoard, setTttBoard] = useState<TttCell[]>(Array(9).fill(null));
  const [tttTurn, setTttTurn] = useState<'X' | 'O'>('X');
  const [tttRoom, setTttRoom] = useState<TicTacToeRoomRecord | null>(null);
  const [tttRoomCodeInput, setTttRoomCodeInput] = useState('');
  const [tttOnlineError, setTttOnlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!tttRoom?.id) return;
    return subscribeTicTacToeRoom(tttRoom.id, (updated) => {
      if (updated) setTttRoom(updated);
    });
  }, [tttRoom?.id]);

  const effectiveTttBoard: TttCell[] =
    tttMode === 'online' && tttRoom
      ? tttRoom.board.map((c) => (c === 'X' || c === 'O' ? c : null))
      : tttBoard;
  const tttEval = evaluateTttBoard(effectiveTttBoard);

  const resetLocalTtt = () => {
    setTttBoard(Array(9).fill(null));
    setTttTurn('X');
    setRewardMsg(null);
  };

  const handleTttClick = async (idx: number) => {
    if (tttMode === 'online' && tttRoom) {
      await makeTicTacToeRoomMove(tttRoom.id, uid, idx);
      return;
    }
    if (tttEval.winner || tttBoard[idx] !== null) return;
    if (tttMode === 'ai' && tttTurn !== 'X') return;

    const next = [...tttBoard];
    next[idx] = tttTurn;
    setTttBoard(next);
    const resAfterHuman = evaluateTttBoard(next);

    if (resAfterHuman.winner) {
      const won = resAfterHuman.winner === 'X';
      const draw = resAfterHuman.winner === 'draw';
      if (won || draw) {
        const res = await claimGamingReward(
          { game: 'tictactoe', mode: tttMode, difficulty: tttDiff, won, draw, score: won ? 100 : 40, durationSec: 25 },
          `ttt_${Date.now()}`
        );
        if (res.xpEarned > 0) setRewardMsg(`+${res.xpEarned} XP, +${res.coinsEarned} Coins!`);
      }
      return;
    }

    if (tttMode === 'local') {
      setTttTurn(tttTurn === 'X' ? 'O' : 'X');
      return;
    }

    // AI Turn
    setTttTurn('O');
    setTimeout(async () => {
      const aiIdx = pickTttAiMove(next, 'O', tttDiff);
      if (aiIdx >= 0) {
        next[aiIdx] = 'O';
        setTttBoard([...next]);
      }
      setTttTurn('X');
      const resAfterAi = evaluateTttBoard(next);
      if (resAfterAi.winner === 'draw') {
        const res = await claimGamingReward(
          { game: 'tictactoe', mode: 'ai', difficulty: tttDiff, won: false, draw: true, score: 40, durationSec: 25 },
          `ttt_draw_${Date.now()}`
        );
        if (res.xpEarned > 0) setRewardMsg(`Draw! +${res.xpEarned} XP, +${res.coinsEarned} Coins!`);
      }
    }, 240);
  };

  // -------------------------------------------------------------------------
  // 2. SNAKE & LADDER STATE
  // -------------------------------------------------------------------------
  const [slWithBot, setSlWithBot] = useState<boolean>(true);
  const [slPlayerCount, setSlPlayerCount] = useState<2 | 3 | 4>(2);
  const [slPositions, setSlPositions] = useState<number[]>([1, 1]);
  const [slTurnIdx, setSlTurnIdx] = useState<number>(0);
  const [slLastDice, setSlLastDice] = useState<number | null>(null);
  const [slLog, setSlLog] = useState<string>('Roll the dice to start!');
  const [slWinnerIdx, setSlWinnerIdx] = useState<number | null>(null);

  const resetSnakeLadder = (count: 2 | 3 | 4 = slPlayerCount) => {
    setSlPlayerCount(count);
    setSlPositions(Array(count).fill(1));
    setSlTurnIdx(0);
    setSlLastDice(null);
    setSlWinnerIdx(null);
    setSlLog('New match started at Square 1!');
    setRewardMsg(null);
  };

  const executeSnakeLadderRoll = (playerIdx: number, positions: number[]) => {
    const roll = 1 + Math.floor(Math.random() * 6);
    setSlLastDice(roll);
    const step = stepSnakeLadderTurn(positions[playerIdx], roll);
    const nextPos = [...positions];
    nextPos[playerIdx] = step.finalSquare;
    setSlPositions(nextPos);

    const pName = playerIdx === 0 ? user.name.split(' ')[0] : slWithBot ? `Bot ${playerIdx}` : `Player ${playerIdx + 1}`;
    const portalNote =
      step.jumpType === 'ladder'
        ? ` climbed Ladder to ${step.finalSquare}!`
        : step.jumpType === 'snake'
          ? ` slid down Snake to ${step.finalSquare}!`
          : step.jumpType === 'bounce'
            ? ' bounced (needs exact roll to reach 100).'
            : ` moved to ${step.finalSquare}.`;
    setSlLog(`${pName} rolled ${roll} and${portalNote}`);

    if (step.won) {
      setSlWinnerIdx(playerIdx);
      if (playerIdx === 0) {
        void claimGamingReward(
          { game: 'snakeladder', mode: slWithBot ? 'ai' : 'local', won: true, score: 100, durationSec: 45 },
          `sl_${Date.now()}`
        ).then((r) => {
          if (r.xpEarned > 0) setRewardMsg(`You reached 100! +${r.xpEarned} XP, +${r.coinsEarned} Coins!`);
        });
      }
      return;
    }

    const nextTurn = step.extraTurn ? playerIdx : (playerIdx + 1) % positions.length;
    setSlTurnIdx(nextTurn);

    if (slWithBot && nextTurn > 0) {
      setTimeout(() => {
        executeSnakeLadderRoll(nextTurn, nextPos);
      }, 450);
    }
  };

  // -------------------------------------------------------------------------
  // 3. SLIDING TILE PUZZLE STATE
  // -------------------------------------------------------------------------
  const [puzzleSize, setPuzzleSize] = useState<3 | 4>(3);
  const [puzzleTiles, setPuzzleTiles] = useState<number[]>(() => generateSolvableSlidingPuzzle(3));
  const [puzzleMoves, setPuzzleMoves] = useState<number>(0);
  const puzzleSolved = isSlidingPuzzleSolved(puzzleTiles);

  const resetPuzzle = (size: 3 | 4 = puzzleSize) => {
    setPuzzleSize(size);
    setPuzzleTiles(generateSolvableSlidingPuzzle(size));
    setPuzzleMoves(0);
    setRewardMsg(null);
  };

  const handleTileClick = (idx: number) => {
    if (puzzleSolved || !canSlideTile(puzzleTiles, idx, puzzleSize)) return;
    const next = slideTileMove(puzzleTiles, idx, puzzleSize);
    if (!next) return;
    const nextMoves = puzzleMoves + 1;
    setPuzzleTiles(next);
    setPuzzleMoves(nextMoves);
    if (isSlidingPuzzleSolved(next)) {
      void claimGamingReward(
        { game: 'puzzle', difficulty: `${puzzleSize}x${puzzleSize}`, won: true, score: Math.max(50, 200 - nextMoves), durationSec: 40 },
        `puzzle_${Date.now()}`
      ).then((r) => {
        if (r.xpEarned > 0) setRewardMsg(`Puzzle Solved! +${r.xpEarned} XP, +${r.coinsEarned} Coins!`);
      });
    }
  };

  // -------------------------------------------------------------------------
  // 4. MEMORY CHALLENGE STATE
  // -------------------------------------------------------------------------
  const [memoryPairs, setMemoryPairs] = useState<6 | 8 | 10>(6);
  const [memoryCards, setMemoryCards] = useState<MemoryCardItem[]>(() => createMemoryDeck(6));
  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [memoryAttempts, setMemoryAttempts] = useState<number>(0);
  const memoryCompleted = memoryCards.length > 0 && memoryCards.every((c) => c.matched);

  const resetMemory = (pairs: 6 | 8 | 10 = memoryPairs) => {
    setMemoryPairs(pairs);
    setMemoryCards(createMemoryDeck(pairs));
    setFlippedIds([]);
    setMemoryAttempts(0);
    setRewardMsg(null);
  };

  const handleMemoryCardClick = (cardId: string) => {
    if (flippedIds.length >= 2) return;
    const target = memoryCards.find((c) => c.id === cardId);
    if (!target || target.flipped || target.matched) return;

    const updated = memoryCards.map((c) => (c.id === cardId ? { ...c, flipped: true } : c));
    const nextFlipped = [...flippedIds, cardId];
    setMemoryCards(updated);
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemoryAttempts((a) => a + 1);
      const [id1, id2] = nextFlipped;
      const c1 = updated.find((c) => c.id === id1)!;
      const c2 = updated.find((c) => c.id === id2)!;
      if (c1.pairId === c2.pairId) {
        const matchedDeck = updated.map((c) =>
          c.id === id1 || c.id === id2 ? { ...c, matched: true, flipped: true } : c
        );
        setMemoryCards(matchedDeck);
        setFlippedIds([]);
        if (matchedDeck.every((c) => c.matched)) {
          void claimGamingReward(
            { game: 'memory', difficulty: `${memoryPairs}_pairs`, won: true, score: memoryPairs * 20, durationSec: 35 },
            `mem_${Date.now()}`
          ).then((r) => {
            if (r.xpEarned > 0) setRewardMsg(`All Pairs Matched! +${r.xpEarned} XP, +${r.coinsEarned} Coins!`);
          });
        }
      } else {
        setTimeout(() => {
          setMemoryCards((cur) =>
            cur.map((c) => (c.id === id1 || c.id === id2 ? { ...c, flipped: false } : c))
          );
          setFlippedIds([]);
        }, 650);
      }
    }
  };

  // -------------------------------------------------------------------------
  // 5. MATH CHALLENGE STATE
  // -------------------------------------------------------------------------
  const [mathTier, setMathTier] = useState<MathChallengeTier>('foundation');
  const [mathActive, setMathActive] = useState<boolean>(false);
  const [mathTimeLeft, setMathTimeLeft] = useState<number>(60);
  const [mathScore, setMathScore] = useState<number>(0);
  const [mathStreak, setMathStreak] = useState<number>(0);
  const [mathIndex, setMathIndex] = useState<number>(0);
  const [mathQuestion, setMathQuestion] = useState<MathChallengeQuestion>(() =>
    generateMathChallengeQuestion('foundation', 0)
  );
  const [mathFinished, setMathFinished] = useState<boolean>(false);

  useEffect(() => {
    if (!mathActive || mathTimeLeft <= 0) return;
    const t = window.setInterval(() => {
      setMathTimeLeft((prev) => {
        if (prev <= 1) {
          setMathActive(false);
          setMathFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [mathActive, mathTimeLeft]);

  useEffect(() => {
    if (mathFinished && mathScore > 0) {
      void claimGamingReward(
        { game: 'math_challenge', difficulty: mathTier, won: mathScore >= 50, score: mathScore, durationSec: 60 },
        `math_${Date.now()}`
      ).then((r) => {
        if (r.xpEarned > 0) setRewardMsg(`Math Sprint Complete! +${r.xpEarned} XP, +${r.coinsEarned} Coins!`);
      });
    }
  }, [mathFinished]);

  const startMathSprint = (tier: MathChallengeTier = mathTier) => {
    setMathTier(tier);
    setMathScore(0);
    setMathStreak(0);
    setMathIndex(0);
    setMathTimeLeft(60);
    setMathFinished(false);
    setRewardMsg(null);
    setMathQuestion(generateMathChallengeQuestion(tier, 0));
    setMathActive(true);
  };

  const answerMathOption = (opt: number) => {
    if (!mathActive) return;
    const correct = opt === mathQuestion.answer;
    if (correct) {
      const nextStreak = mathStreak + 1;
      setMathStreak(nextStreak);
      setMathScore((s) => s + 10 + Math.min(20, nextStreak * 2));
    } else {
      setMathStreak(0);
    }
    const nextIdx = mathIndex + 1;
    setMathIndex(nextIdx);
    setMathQuestion(generateMathChallengeQuestion(mathTier, nextIdx));
  };

  const gameTabs: Array<{ id: MiniArcadeGameId; label: string; icon: any }> = [
    { id: 'tictactoe', label: 'Tic-Tac-Toe', icon: Grid3X3 },
    { id: 'snakeladder', label: 'Snake & Ladder', icon: Dices },
    { id: 'puzzle', label: 'Tile Puzzle', icon: LayoutGrid },
    { id: 'memory', label: 'Memory Match', icon: Brain },
    { id: 'math_challenge', label: 'Math Sprint', icon: Calculator },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="arcade-minigames-modal"
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        {/* Top Navigation Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2 bg-slate-50 dark:bg-slate-950">
          <div className="flex-1 flex flex-wrap items-center gap-1.5">
            {gameTabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setGame(t.id);
                    setRewardMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    game === t.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="arcade-modal-close-btn"
            onClick={onClose}
            aria-label="Close arcade modal"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {rewardMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>{rewardMsg}</span>
            </div>
          )}

          {/* 1. TIC-TAC-TOE */}
          {game === 'tictactoe' && (
            <div className="space-y-4" data-testid="game-tictactoe">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {(['ai', 'local', 'online'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setTttMode(m);
                        resetLocalTtt();
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        tttMode === m
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m === 'ai' ? 'vs AI' : m === 'local' ? 'Local 2P' : 'Online Room'}
                    </button>
                  ))}
                  {tttMode === 'ai' && (
                    <select
                      value={tttDiff}
                      onChange={(e) => setTttDiff(e.target.value as TttDifficulty)}
                      className="text-xs font-bold bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-1.5 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="easy">Easy AI</option>
                      <option value="medium">Medium AI</option>
                      <option value="hard">Unbeatable Minimax</option>
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    tttMode === 'online' && tttRoom
                      ? void resetTicTacToeRoomBoard(tttRoom.id)
                      : resetLocalTtt()
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Board
                </button>
              </div>

              {tttMode === 'online' && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  {!isAuthenticated ? (
                    <p className="text-xs text-amber-600 dark:text-amber-300 font-bold">
                      Sign in with Google to create or join real-time multiplayer Tic-Tac-Toe rooms.
                    </p>
                  ) : !tttRoom ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setTttOnlineError(null);
                          try {
                            const created = await createTicTacToeRoom(uid, user.name);
                            setTttRoom(created);
                          } catch (err: any) {
                            setTttOnlineError(err?.message || 'Failed to create room.');
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Create Room Code
                      </button>
                      <input
                        type="text"
                        value={tttRoomCodeInput}
                        onChange={(e) => setTttRoomCodeInput(e.target.value.toUpperCase())}
                        placeholder="Enter 6-char Code"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold uppercase w-40"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setTttOnlineError(null);
                          try {
                            const joined = await joinTicTacToeRoomByCode(tttRoomCodeInput, uid, user.name);
                            setTttRoom(joined);
                          } catch (err: any) {
                            setTttOnlineError(err?.message || 'Could not join room.');
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Join Room
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>
                        Room Code: <strong className="font-mono text-indigo-600 dark:text-indigo-400">{tttRoom.roomCode}</strong> •{' '}
                        {tttRoom.status === 'waiting'
                          ? 'Waiting for Player 2...'
                          : `${tttRoom.hostName} (X) vs ${tttRoom.guestName || 'Player 2'} (O)`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTttRoom(null)}
                        className="text-rose-500 font-bold cursor-pointer"
                      >
                        Leave Room
                      </button>
                    </div>
                  )}
                  {tttOnlineError && <p className="text-xs text-rose-500 font-bold">{tttOnlineError}</p>}
                </div>
              )}

              <div className="text-center text-sm font-extrabold">
                {tttEval.winner === 'draw'
                  ? 'Match Draw!'
                  : tttEval.winner
                    ? `Winner: ${tttEval.winner}!`
                    : `Current Turn: ${tttMode === 'online' && tttRoom ? tttRoom.turn : tttTurn}`}
              </div>

              <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto">
                {effectiveTttBoard.map((cell, idx) => {
                  const isWinCell = tttEval.winningLine?.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`ttt-cell-${idx}`}
                      onClick={() => void handleTttClick(idx)}
                      className={`h-24 rounded-2xl text-3xl font-black border-2 transition-all cursor-pointer flex items-center justify-center ${
                        isWinCell
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-500'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      } ${cell === 'X' ? 'text-indigo-500' : 'text-rose-500'}`}
                    >
                      {cell}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. SNAKE & LADDER */}
          {game === 'snakeladder' && (
            <div className="space-y-4" data-testid="game-snakeladder">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSlWithBot(true);
                      resetSnakeLadder(2);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      slWithBot ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    vs AI Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSlWithBot(false);
                      resetSnakeLadder(slPlayerCount);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      !slWithBot ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Local Multiplayer
                  </button>
                  <select
                    value={slPlayerCount}
                    onChange={(e) => resetSnakeLadder(Number(e.target.value) as 2 | 3 | 4)}
                    className="text-xs font-bold bg-slate-50 dark:bg-slate-800 rounded-xl px-2.5 py-1.5 border border-slate-200 dark:border-slate-700"
                  >
                    <option value={2}>2 Players</option>
                    <option value={3}>3 Players</option>
                    <option value={4}>4 Players</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="snakeladder-roll-btn"
                    disabled={slWinnerIdx !== null || (slWithBot && slTurnIdx > 0)}
                    onClick={() => executeSnakeLadderRoll(slTurnIdx, slPositions)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
                  >
                    <Dices className="w-4 h-4" />
                    <span>{slLastDice ? `Roll Dice (Last: ${slLastDice})` : 'Roll Dice'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => resetSnakeLadder(slPlayerCount)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                <span>{slLog}</span>
                <div className="flex items-center gap-2">
                  {slPositions.map((pos, idx) => (
                    <span
                      key={idx}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-black text-white ${
                        idx === 0 ? 'bg-indigo-600' : idx === 1 ? 'bg-rose-500' : idx === 2 ? 'bg-amber-500' : 'bg-emerald-600'
                      }`}
                    >
                      P{idx + 1}: #{pos}
                    </span>
                  ))}
                </div>
              </div>

              {/* 10x10 Zigzag Board */}
              <div className="grid grid-cols-10 gap-1 max-w-xl mx-auto">
                {Array.from({ length: 10 }, (_, rowIdx) => {
                  const topRow = 9 - rowIdx;
                  const rowSquares = Array.from({ length: 10 }, (_, colIdx) =>
                    topRow % 2 === 0 ? topRow * 10 + colIdx + 1 : topRow * 10 + (10 - colIdx)
                  );
                  return rowSquares.map((sq) => {
                    const portal = SNAKES_AND_LADDERS_MAP[sq];
                    const tokensHere = slPositions
                      .map((p, idx) => (p === sq ? idx : -1))
                      .filter((i) => i !== -1);
                    return (
                      <div
                        key={sq}
                        className={`aspect-square rounded-lg border text-[10px] font-bold flex flex-col items-center justify-between p-0.5 ${
                          portal?.type === 'ladder'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                            : portal?.type === 'snake'
                              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                              : sq === 100
                                ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 text-amber-800'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        <span className="leading-none">{sq}</span>
                        {portal && (
                          <span className="text-[8px] leading-none">
                            {portal.type === 'ladder' ? `↑${portal.to}` : `↓${portal.to}`}
                          </span>
                        )}
                        {tokensHere.length > 0 && (
                          <div className="flex gap-0.5">
                            {tokensHere.map((pIdx) => (
                              <span
                                key={pIdx}
                                className={`w-2.5 h-2.5 rounded-full border border-white ${
                                  pIdx === 0 ? 'bg-indigo-600' : pIdx === 1 ? 'bg-rose-500' : pIdx === 2 ? 'bg-amber-500' : 'bg-emerald-600'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })}
              </div>
            </div>
          )}

          {/* 3. SLIDING TILE PUZZLE */}
          {game === 'puzzle' && (
            <div className="space-y-4" data-testid="game-puzzle">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => resetPuzzle(3)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      puzzleSize === 3 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    3×3 (8-Puzzle)
                  </button>
                  <button
                    type="button"
                    onClick={() => resetPuzzle(4)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      puzzleSize === 4 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    4×4 (15-Puzzle)
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="tabular-nums">Moves: {puzzleMoves}</span>
                  <button
                    type="button"
                    onClick={() => resetPuzzle(puzzleSize)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Shuffle
                  </button>
                </div>
              </div>

              <div
                className={`grid gap-2 mx-auto ${puzzleSize === 3 ? 'grid-cols-3 max-w-xs' : 'grid-cols-4 max-w-sm'}`}
              >
                {puzzleTiles.map((tile, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={tile === 0}
                    onClick={() => handleTileClick(idx)}
                    className={`aspect-square rounded-2xl text-xl font-black transition-all ${
                      tile === 0
                        ? 'bg-transparent border-2 border-dashed border-slate-200 dark:border-slate-800'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md cursor-pointer'
                    }`}
                  >
                    {tile !== 0 ? tile : ''}
                  </button>
                ))}
              </div>
              {puzzleSolved && (
                <p className="text-center text-sm font-black text-emerald-500">
                  Solved in {puzzleMoves} moves!
                </p>
              )}
            </div>
          )}

          {/* 4. MEMORY CHALLENGE */}
          {game === 'memory' && (
            <div className="space-y-4" data-testid="game-memory">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {([6, 8, 10] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => resetMemory(p)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        memoryPairs === p ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {p} STEM Pairs
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="tabular-nums">Attempts: {memoryAttempts}</span>
                  <button
                    type="button"
                    onClick={() => resetMemory(memoryPairs)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restart
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {memoryCards.map((card) => {
                  const revealed = card.flipped || card.matched;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleMemoryCardClick(card.id)}
                      className={`h-20 rounded-2xl p-2 border-2 transition-all flex flex-col items-center justify-center text-center cursor-pointer ${
                        card.matched
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-emerald-300'
                          : revealed
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-700 dark:text-indigo-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-indigo-500'
                      }`}
                    >
                      {revealed ? (
                        <>
                          <span className="text-xs font-black">{card.label}</span>
                          <span className="text-[10px] opacity-80">{card.subLabel}</span>
                        </>
                      ) : (
                        <Sparkles className="w-5 h-5 text-indigo-400" />
                      )}
                    </button>
                  );
                })}
              </div>
              {memoryCompleted && (
                <p className="text-center text-sm font-black text-emerald-500">
                  All {memoryPairs} STEM pairs matched in {memoryAttempts} attempts!
                </p>
              )}
            </div>
          )}

          {/* 5. MATH CHALLENGE */}
          {game === 'math_challenge' && (
            <div className="space-y-4" data-testid="game-math-challenge">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'foundation', label: 'Foundation' },
                      { id: 'intermediate', label: 'ICSE Algebra' },
                      { id: 'jee_sprint', label: 'JEE Sprint' },
                    ] as Array<{ id: MathChallengeTier; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => startMathSprint(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        mathTier === t.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs font-extrabold tabular-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                    Time: {mathTimeLeft}s
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    Score: {mathScore}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    Streak: {mathStreak}
                  </span>
                </div>
              </div>

              {!mathActive && !mathFinished ? (
                <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                  <Calculator className="w-8 h-8 text-indigo-500 mx-auto" />
                  <h3 className="text-base font-extrabold">60-Second Rapid Math Challenge</h3>
                  <p className="text-xs text-slate-500">Solve as many problems as possible before time runs out to earn XP &amp; Coins!</p>
                  <button
                    type="button"
                    data-testid="math-start-btn"
                    onClick={() => startMathSprint(mathTier)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" /> Start 60s Sprint
                  </button>
                </div>
              ) : mathFinished ? (
                <div className="p-8 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-center space-y-3">
                  <Trophy className="w-8 h-8 text-amber-500 mx-auto" />
                  <h3 className="text-lg font-black">Time Up! Final Score: {mathScore}</h3>
                  <button
                    type="button"
                    onClick={() => startMathSprint(mathTier)}
                    className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Play Again
                  </button>
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4 text-center">
                  <span className="px-2.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                    {mathQuestion.topicTag}
                  </span>
                  <h3 data-testid="math-question-prompt" className="text-xl sm:text-2xl font-black">
                    {mathQuestion.prompt}
                  </h3>
                  <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
                    {mathQuestion.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => answerMathOption(opt)}
                        className="py-3.5 px-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 hover:border-indigo-500 text-base font-black cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
