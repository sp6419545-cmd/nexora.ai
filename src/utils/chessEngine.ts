import { Chess, Move, PieceSymbol, Color, Square } from 'chess.js';

export type ChessDifficulty = 'Easy' | 'Medium' | 'Hard';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface BoardCell {
  square: Square;
  piece: { type: PieceSymbol; color: Color } | null;
}

export interface ChessMoveExecutionResult {
  ok: boolean;
  error?: string;
  fen: string;
  pgn: string;
  turn: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  captured?: string;
  promotion?: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  status: 'active' | 'checkmate' | 'stalemate' | 'draw';
  winnerColor: 'w' | 'b' | 'draw' | '';
  reason: string;
}

export function buildUsername(name: string, uid: string): string {
  const cleanName = (name || 'scholar')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 14);
  const suffix = (uid || '0000').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toLowerCase() || '0000';
  return `${cleanName || 'scholar'}_${suffix}`;
}

export function buildInviteCode(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(5, 'X').slice(0, 5);
  return `NXR-${suffix}`;
}

export function generateChessRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getBoardMatrix(fen: string, flipped: boolean = false): BoardCell[][] {
  const chess = new Chess(fen);
  const raw = chess.board(); // 8x8 [rank8..rank1][a..h]
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const matrix: BoardCell[][] = [];

  for (let rIdx = 0; rIdx < 8; rIdx++) {
    const r = flipped ? 7 - rIdx : rIdx;
    const rankNum = 8 - r;
    const row: BoardCell[] = [];
    for (let cIdx = 0; cIdx < 8; cIdx++) {
      const c = flipped ? 7 - cIdx : cIdx;
      const square = `${files[c]}${rankNum}` as Square;
      const cell = raw[r][c];
      row.push({
        square,
        piece: cell ? { type: cell.type, color: cell.color } : null,
      });
    }
    matrix.push(row);
  }
  return matrix;
}

export function getLegalMovesForSquare(fen: string, square: Square): Move[] {
  const chess = new Chess(fen);
  return chess.moves({ square, verbose: true });
}

export function isPromotionRequired(fen: string, from: Square, to: Square): boolean {
  const chess = new Chess(fen);
  const legal = chess.moves({ square: from, verbose: true });
  return legal.some((m) => m.to === to && Boolean(m.promotion));
}

export function findCheckedKingSquare(fen: string): Square | null {
  const chess = new Chess(fen);
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  const board = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.color === turn) {
        return `${files[c]}${8 - r}` as Square;
      }
    }
  }
  return null;
}

export function executeChessMove(
  fen: string,
  moveInput: { from: string; to: string; promotion?: PromotionPiece },
  existingPgn?: string
): ChessMoveExecutionResult {
  const chess = new Chess(fen);
  if (existingPgn) {
    try {
      const replay = new Chess();
      replay.loadPgn(existingPgn);
      if (replay.fen() === fen) {
        return executeOnChessInstance(replay, moveInput);
      }
    } catch {
      // Fallback to FEN directly
    }
  }
  return executeOnChessInstance(chess, moveInput);
}

function executeOnChessInstance(
  chess: Chess,
  moveInput: { from: string; to: string; promotion?: PromotionPiece }
): ChessMoveExecutionResult {
  try {
    const res = chess.move({
      from: moveInput.from,
      to: moveInput.to,
      promotion: moveInput.promotion || 'q',
    });

    if (!res) {
      return {
        ok: false,
        error: 'Illegal chess move.',
        fen: chess.fen(),
        pgn: chess.pgn(),
        turn: chess.turn(),
        san: '',
        from: moveInput.from,
        to: moveInput.to,
        isCheck: chess.inCheck(),
        isCheckmate: false,
        isStalemate: false,
        isDraw: false,
        status: 'active',
        winnerColor: '',
        reason: '',
      };
    }

    const isCheckmate = chess.isCheckmate();
    const isStalemate = chess.isStalemate();
    const isDraw = !isCheckmate && !isStalemate && chess.isDraw();

    let status: 'active' | 'checkmate' | 'stalemate' | 'draw' = 'active';
    let winnerColor: 'w' | 'b' | 'draw' | '' = '';
    let reason = '';

    if (isCheckmate) {
      status = 'checkmate';
      winnerColor = res.color; // side that just moved wins
      reason = `Checkmate! ${res.color === 'w' ? 'White' : 'Black'} wins.`;
    } else if (isStalemate) {
      status = 'stalemate';
      winnerColor = 'draw';
      reason = 'Stalemate — Game drawn.';
    } else if (isDraw) {
      status = 'draw';
      winnerColor = 'draw';
      if (chess.isInsufficientMaterial()) {
        reason = 'Draw by insufficient checkmating material.';
      } else if (chess.isThreefoldRepetition()) {
        reason = 'Draw by threefold repetition.';
      } else {
        reason = 'Draw by fifty-move rule.';
      }
    }

    return {
      ok: true,
      fen: chess.fen(),
      pgn: chess.pgn(),
      turn: chess.turn(),
      san: res.san,
      from: res.from,
      to: res.to,
      captured: res.captured,
      promotion: res.promotion,
      isCheck: chess.inCheck(),
      isCheckmate,
      isStalemate,
      isDraw,
      status,
      winnerColor,
      reason,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Invalid move coordinates.',
      fen: chess.fen(),
      pgn: chess.pgn(),
      turn: chess.turn(),
      san: '',
      from: moveInput.from,
      to: moveInput.to,
      isCheck: chess.inCheck(),
      isCheckmate: false,
      isStalemate: false,
      isDraw: false,
      status: 'active',
      winnerColor: '',
      reason: '',
    };
  }
}

export function extractCapturedMaterial(fen: string): {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  whiteAdvantage: number;
} {
  const initialCounts: Record<PieceSymbol, number> = {
    p: 8,
    n: 2,
    b: 2,
    r: 2,
    q: 1,
    k: 1,
  };
  const pieceValues: Record<PieceSymbol, number> = {
    p: 1,
    n: 3,
    b: 3,
    r: 5,
    q: 9,
    k: 0,
  };

  const onBoardW: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const onBoardB: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  const chess = new Chess(fen);
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') onBoardW[cell.type]++;
      else onBoardB[cell.type]++;
    }
  }

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const sym of order) {
    whiteMaterial += onBoardW[sym] * pieceValues[sym];
    blackMaterial += onBoardB[sym] * pieceValues[sym];

    const missingBlack = Math.max(0, initialCounts[sym] - onBoardB[sym]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(sym);

    const missingWhite = Math.max(0, initialCounts[sym] - onBoardW[sym]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(sym);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMaterial - blackMaterial,
  };
}

// ---------- Chess AI Engine (Easy / Medium / Hard) ----------

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Positional tables from White's perspective (rank 8 at index 0 .. rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstBonus(type: PieceSymbol, color: Color, r: number, c: number): number {
  const row = color === 'w' ? r : 7 - r;
  switch (type) {
    case 'p':
      return PAWN_PST[row][c];
    case 'n':
      return KNIGHT_PST[row][c];
    case 'b':
      return BISHOP_PST[row][c];
    case 'r':
      return ROOK_PST[row][c];
    case 'q':
      return QUEEN_PST[row][c];
    case 'k':
      return KING_PST[row][c];
  }
}

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p.type] + getPstBonus(p.type, p.color, r, c);
      score += p.color === 'w' ? val : -val;
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreMove = (m: Move) => {
      let s = 0;
      if (m.captured) {
        s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
      }
      if (m.promotion) s += PIECE_VALUES[m.promotion];
      if (m.san.includes('+')) s += 40;
      return s;
    };
    return scoreMove(b) - scoreMove(a);
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  deadlineMs: number
): number {
  if (depth === 0 || chess.isGameOver() || Date.now() >= deadlineMs) {
    const base = evaluateBoard(chess);
    // Prefer quicker checkmates
    if (base > 90000) return base + depth * 10;
    if (base < -90000) return base - depth * 10;
    return base;
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, false, deadlineMs);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha || Date.now() >= deadlineMs) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, true, deadlineMs);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha || Date.now() >= deadlineMs) break;
    }
    return minEval;
  }
}

export function pickComputerMove(
  fen: string,
  difficulty: ChessDifficulty
): { from: string; to: string; promotion?: PromotionPiece } | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  const botColor = chess.turn();
  const maximizingWhite = botColor === 'w';

  if (difficulty === 'Easy') {
    // Capture-aware beginner bot: prefers captures 65% of the time, otherwise varied legal move
    const captures = orderMoves(legalMoves.filter((m) => Boolean(m.captured || m.promotion)));
    if (captures.length > 0 && Math.random() < 0.65) {
      const chosen = captures[0];
      return {
        from: chosen.from,
        to: chosen.to,
        promotion: chosen.promotion as PromotionPiece | undefined,
      };
    }
    const pool = legalMoves.slice(0, Math.min(legalMoves.length, 10));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    return {
      from: pick.from,
      to: pick.to,
      promotion: pick.promotion as PromotionPiece | undefined,
    };
  }

  const searchDepth = difficulty === 'Hard' ? 3 : 2;
  const deadlineMs = Date.now() + (difficulty === 'Hard' ? 750 : 350);
  const ordered = orderMoves(legalMoves);

  let bestMove = ordered[0];
  let bestScore = maximizingWhite ? -Infinity : Infinity;

  for (const move of ordered) {
    chess.move(move);
    const score = minimax(chess, searchDepth - 1, -Infinity, Infinity, !maximizingWhite, deadlineMs);
    chess.undo();

    // Small tie-breaking jitter in Medium so games feel fresh
    const jitter = difficulty === 'Medium' ? (Math.random() - 0.5) * 6 : 0;
    const adjusted = score + jitter;

    if (maximizingWhite) {
      if (adjusted > bestScore) {
        bestScore = adjusted;
        bestMove = move;
      }
    } else {
      if (adjusted < bestScore) {
        bestScore = adjusted;
        bestMove = move;
      }
    }
  }

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion as PromotionPiece | undefined,
  };
}
