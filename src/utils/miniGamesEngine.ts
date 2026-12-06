// Pure decoupled engines for Tic-Tac-Toe, Snake & Ladder, Sliding Puzzle, Memory Challenge, and Math Challenge

// =============================================================================
// 1. TIC-TAC-TOE (Local, Unbeatable Minimax AI, Easy/Medium AI, Room State)
// =============================================================================

export type TttCell = 'X' | 'O' | null;
export type TttDifficulty = 'easy' | 'medium' | 'hard';

const TTT_LINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function evaluateTttBoard(board: ReadonlyArray<TttCell>): {
  winner: 'X' | 'O' | 'draw' | null;
  winningLine: [number, number, number] | null;
} {
  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], winningLine: line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', winningLine: null };
  }
  return { winner: null, winningLine: null };
}

function minimaxTtt(
  board: TttCell[],
  depth: number,
  isMaximizing: boolean,
  aiSymbol: 'X' | 'O',
  humanSymbol: 'X' | 'O'
): number {
  const { winner } = evaluateTttBoard(board);
  if (winner === aiSymbol) return 10 - depth;
  if (winner === humanSymbol) return depth - 10;
  if (winner === 'draw') return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i += 1) {
      if (board[i] === null) {
        board[i] = aiSymbol;
        best = Math.max(best, minimaxTtt(board, depth + 1, false, aiSymbol, humanSymbol));
        board[i] = null;
      }
    }
    return best;
  }

  let best = Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === null) {
      board[i] = humanSymbol;
      best = Math.min(best, minimaxTtt(board, depth + 1, true, aiSymbol, humanSymbol));
      board[i] = null;
    }
  }
  return best;
}

export function pickTttAiMove(
  board: ReadonlyArray<TttCell>,
  aiSymbol: 'X' | 'O',
  difficulty: TttDifficulty = 'hard'
): number {
  const emptyIndices = board
    .map((v, idx) => (v === null ? idx : -1))
    .filter((idx) => idx !== -1);
  if (emptyIndices.length === 0) return -1;

  if (difficulty === 'easy') {
    return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
  }

  const humanSymbol: 'X' | 'O' = aiSymbol === 'X' ? 'O' : 'X';

  if (difficulty === 'medium' && Math.random() < 0.35) {
    // Win immediately if possible, otherwise occasionally pick random
    for (const idx of emptyIndices) {
      const copy = [...board];
      copy[idx] = aiSymbol;
      if (evaluateTttBoard(copy).winner === aiSymbol) return idx;
    }
    return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
  }

  let bestScore = -Infinity;
  let bestMove = emptyIndices[0];
  const copy = [...board];
  for (const idx of emptyIndices) {
    copy[idx] = aiSymbol;
    const score = minimaxTtt(copy, 0, false, aiSymbol, humanSymbol);
    copy[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMove = idx;
    }
  }
  return bestMove;
}

// =============================================================================
// 2. SNAKE & LADDER (2-4 Players / AI Bots, Deterministic Jumps)
// =============================================================================

export const SNAKES_AND_LADDERS_MAP: Record<number, { to: number; type: 'ladder' | 'snake' }> = {
  4: { to: 25, type: 'ladder' },
  13: { to: 46, type: 'ladder' },
  33: { to: 49, type: 'ladder' },
  42: { to: 63, type: 'ladder' },
  50: { to: 69, type: 'ladder' },
  62: { to: 81, type: 'ladder' },
  74: { to: 92, type: 'ladder' },
  27: { to: 5, type: 'snake' },
  40: { to: 3, type: 'snake' },
  43: { to: 18, type: 'snake' },
  54: { to: 31, type: 'snake' },
  66: { to: 45, type: 'snake' },
  76: { to: 58, type: 'snake' },
  89: { to: 53, type: 'snake' },
  99: { to: 41, type: 'snake' },
};

export interface SnakeLadderStepResult {
  from: number;
  rolled: number;
  landedSquare: number;
  finalSquare: number;
  jumpType: 'ladder' | 'snake' | 'bounce' | 'none';
  extraTurn: boolean;
  won: boolean;
}

export function stepSnakeLadderTurn(currentPos: number, diceRoll: number): SnakeLadderStepResult {
  const safeRoll = Math.max(1, Math.min(6, Math.round(diceRoll)));
  const safePos = Math.max(0, Math.min(100, Math.round(currentPos)));
  const rawNext = safePos + safeRoll;

  if (rawNext > 100) {
    return {
      from: safePos,
      rolled: safeRoll,
      landedSquare: safePos,
      finalSquare: safePos,
      jumpType: 'bounce',
      extraTurn: false,
      won: false,
    };
  }

  const portal = SNAKES_AND_LADDERS_MAP[rawNext];
  const finalSquare = portal ? portal.to : rawNext;
  const won = finalSquare === 100;

  return {
    from: safePos,
    rolled: safeRoll,
    landedSquare: rawNext,
    finalSquare,
    jumpType: portal ? portal.type : 'none',
    extraTurn: !won && safeRoll === 6,
    won,
  };
}

// =============================================================================
// 3. SLIDING TILE PUZZLE (3x3 8-Puzzle & 4x4 15-Puzzle, Solvability Verified)
// =============================================================================

export function isSlidingPuzzleSolved(tiles: ReadonlyArray<number>): boolean {
  const n = tiles.length;
  for (let i = 0; i < n - 1; i += 1) {
    if (tiles[i] !== i + 1) return false;
  }
  return tiles[n - 1] === 0;
}

export function countPuzzleInversions(tiles: ReadonlyArray<number>): number {
  let inversions = 0;
  for (let i = 0; i < tiles.length; i += 1) {
    if (tiles[i] === 0) continue;
    for (let j = i + 1; j < tiles.length; j += 1) {
      if (tiles[j] !== 0 && tiles[i] > tiles[j]) {
        inversions += 1;
      }
    }
  }
  return inversions;
}

export function isSlidingPuzzleSolvable(tiles: ReadonlyArray<number>, size: number): boolean {
  const inversions = countPuzzleInversions(tiles);
  if (size % 2 === 1) {
    return inversions % 2 === 0;
  }
  const blankIdx = tiles.indexOf(0);
  const blankRowFromBottom = size - Math.floor(blankIdx / size);
  return (blankRowFromBottom % 2 === 0) !== (inversions % 2 === 0);
}

export function canSlideTile(tiles: ReadonlyArray<number>, tileIndex: number, size: number): boolean {
  const blankIndex = tiles.indexOf(0);
  if (blankIndex === -1 || tileIndex < 0 || tileIndex >= tiles.length || tileIndex === blankIndex) {
    return false;
  }
  const r1 = Math.floor(tileIndex / size);
  const c1 = tileIndex % size;
  const r2 = Math.floor(blankIndex / size);
  const c2 = blankIndex % size;
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

export function slideTileMove(tiles: ReadonlyArray<number>, tileIndex: number, size: number): number[] | null {
  if (!canSlideTile(tiles, tileIndex, size)) return null;
  const blankIndex = tiles.indexOf(0);
  const next = [...tiles];
  next[blankIndex] = next[tileIndex];
  next[tileIndex] = 0;
  return next;
}

export function generateSolvableSlidingPuzzle(size: 3 | 4 = 3): number[] {
  const total = size * size;
  const arr = Array.from({ length: total }, (_, idx) => (idx + 1) % total);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (!isSlidingPuzzleSolvable(arr, size)) {
    // Swap first two non-zero tiles to flip parity
    const a = arr[0] !== 0 ? 0 : 1;
    const b = arr[1] !== 0 && 1 !== a ? 1 : 2;
    [arr[a], arr[b]] = [arr[b], arr[a]];
  }
  if (isSlidingPuzzleSolved(arr)) {
    // Perform two valid moves so it's never already solved
    return slideTileMove(arr, total - 2, size) || arr;
  }
  return arr;
}

// =============================================================================
// 4. MEMORY CHALLENGE (STEM Symbol & Formula Matching)
// =============================================================================

export interface MemoryCardItem {
  id: string;
  pairId: string;
  label: string;
  subLabel: string;
  flipped: boolean;
  matched: boolean;
}

const MEMORY_STEM_PAIRS: ReadonlyArray<{ pairId: string; a: [string, string]; b: [string, string] }> = [
  { pairId: 'ohm', a: ['V = IR', "Ohm's Law"], b: ['Volt / Amp', 'Resistance'] },
  { pairId: 'newton', a: ['F = ma', '2nd Law'], b: ['kg·m/s²', 'Newton'] },
  { pairId: 'kinetic', a: ['½mv²', 'Kinetic E'], b: ['Joule', 'Energy Unit'] },
  { pairId: 'water', a: ['H₂O', 'Water'], b: ['18 g/mol', 'Molar Mass'] },
  { pairId: 'pythagoras', a: ['a² + b² = c²', 'Right Triangle'], b: ['Hypotenuse', 'Geometry'] },
  { pairId: 'gravity', a: ['g ≈ 9.8', 'm/s²'], b: ['Free Fall', 'Earth Accel'] },
  { pairId: 'light', a: ['c = fλ', 'Wave Speed'], b: ['3×10⁸ m/s', 'Light Speed'] },
  { pairId: 'area_circle', a: ['πr²', 'Circle Area'], b: ['2πr', 'Circumference'] },
  { pairId: 'power', a: ['P = W/t', 'Power'], b: ['Watt', 'J/s'] },
  { pairId: 'density', a: ['ρ = m/V', 'Density'], b: ['kg/m³', 'SI Unit'] },
];

export function createMemoryDeck(pairCount: 6 | 8 | 10 = 6): MemoryCardItem[] {
  const chosen = MEMORY_STEM_PAIRS.slice(0, pairCount);
  const cards: MemoryCardItem[] = [];
  chosen.forEach((pair) => {
    cards.push({
      id: `${pair.pairId}_a`,
      pairId: pair.pairId,
      label: pair.a[0],
      subLabel: pair.a[1],
      flipped: false,
      matched: false,
    });
    cards.push({
      id: `${pair.pairId}_b`,
      pairId: pair.pairId,
      label: pair.b[0],
      subLabel: pair.b[1],
      flipped: false,
      matched: false,
    });
  });

  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// =============================================================================
// 5. MATH CHALLENGE (Timed Arithmetic, Algebra & JEE Foundation Sprint)
// =============================================================================

export type MathChallengeTier = 'foundation' | 'intermediate' | 'jee_sprint';

export interface MathChallengeQuestion {
  id: string;
  prompt: string;
  options: number[];
  answer: number;
  topicTag: string;
}

export function generateMathChallengeQuestion(
  tier: MathChallengeTier,
  index: number
): MathChallengeQuestion {
  const r = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
  let prompt = '';
  let answer = 0;
  let topicTag = 'Arithmetic';

  if (tier === 'foundation') {
    const kind = index % 3;
    if (kind === 0) {
      const a = r(12, 48);
      const b = r(14, 39);
      prompt = `${a} + ${b} = ?`;
      answer = a + b;
      topicTag = 'Mental Sum';
    } else if (kind === 1) {
      const a = r(6, 16);
      const b = r(4, 12);
      prompt = `${a} × ${b} = ?`;
      answer = a * b;
      topicTag = 'Multiplication';
    } else {
      const pct = [10, 20, 25, 50][r(0, 3)];
      const base = r(2, 18) * 20;
      prompt = `${pct}% of ${base} = ?`;
      answer = (pct * base) / 100;
      topicTag = 'Percentage';
    }
  } else if (tier === 'intermediate') {
    const kind = index % 3;
    if (kind === 0) {
      const x = r(3, 15);
      const a = r(2, 6);
      const b = r(3, 14);
      const rhs = a * x + b;
      prompt = `Solve for x: ${a}x + ${b} = ${rhs}`;
      answer = x;
      topicTag = 'Linear Algebra';
    } else if (kind === 1) {
      const n = r(11, 25);
      prompt = `${n}² − 10 = ?`;
      answer = n * n - 10;
      topicTag = 'Squares';
    } else {
      const l = r(6, 18);
      const w = r(4, 14);
      prompt = `Perimeter of rectangle (${l} × ${w}) = ?`;
      answer = 2 * (l + w);
      topicTag = 'Geometry';
    }
  } else {
    const kind = index % 3;
    if (kind === 0) {
      const r1 = r(2, 9);
      const r2 = r(2, 9);
      prompt = `Sum of roots of x² − ${r1 + r2}x + ${r1 * r2} = 0`;
      answer = r1 + r2;
      topicTag = 'Quadratics';
    } else if (kind === 1) {
      const a = r(2, 5);
      const b = r(3, 9);
      prompt = `If f(x) = ${a}x² + ${b}, find f'(3)`;
      answer = 2 * a * 3;
      topicTag = 'Calculus';
    } else {
      const n = r(5, 8);
      prompt = `Value of ${n}C2 (combinations) = ?`;
      answer = (n * (n - 1)) / 2;
      topicTag = 'Combinatorics';
    }
  }

  const distractors = new Set<number>([answer]);
  const offsets = [-6, -4, -2, -1, 1, 2, 4, 6, 10, -10];
  while (distractors.size < 4) {
    const delta = offsets[Math.floor(Math.random() * offsets.length)];
    const candidate = answer + delta;
    if (candidate >= 0) distractors.add(candidate);
  }
  const options = Array.from(distractors).sort((a, b) => a - b);

  return {
    id: `mathq_${index}_${Date.now()}`,
    prompt,
    options,
    answer,
    topicTag,
  };
}
