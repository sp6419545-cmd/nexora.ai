import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_FEN,
  executeChessMove,
  getLegalMovesForSquare,
  isPromotionRequired,
  pickComputerMove,
  extractCapturedMaterial,
  buildUsername,
  buildInviteCode,
} from './chessEngine';

test('chessEngine enforces legal opening moves and blocks illegal jumps', () => {
  const valid = executeChessMove(INITIAL_FEN, { from: 'e2', to: 'e4' });
  assert.equal(valid.ok, true);
  assert.equal(valid.turn, 'b');
  assert.equal(valid.san, 'e4');

  const illegal = executeChessMove(INITIAL_FEN, { from: 'e2', to: 'e5' });
  assert.equal(illegal.ok, false);
});

test('chessEngine supports castling (kingside & queenside) when legal', () => {
  const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
  const wk = executeChessMove(castleFen, { from: 'e1', to: 'g1' });
  assert.equal(wk.ok, true);
  assert.equal(wk.san, 'O-O');

  const bq = executeChessMove(wk.fen, { from: 'e8', to: 'c8' });
  assert.equal(bq.ok, true);
  assert.equal(bq.san, 'O-O-O');
});

test('chessEngine supports en passant capture', () => {
  // White pawn on e5, Black plays d7-d5 allowing exd6 e.p.
  const fenAfterD5 = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
  const ep = executeChessMove(fenAfterD5, { from: 'e5', to: 'd6' });
  assert.equal(ep.ok, true);
  assert.equal(ep.san, 'exd6');
  assert.equal(ep.captured, 'p');
});

test('chessEngine detects pawn promotion and promotes to all 4 allowed pieces (no King) for White & Black', () => {
  // White pawn e7 promotes to Knight on e8 delivering check to Black King on g7
  const promoFen = '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1';
  assert.equal(isPromotionRequired(promoFen, 'e7', 'e8'), true);
  assert.equal(isPromotionRequired(promoFen, 'e1', 'e2'), false);

  for (const piece of ['q', 'r', 'b', 'n'] as const) {
    const promoted = executeChessMove(promoFen, { from: 'e7', to: 'e8', promotion: piece });
    assert.equal(promoted.ok, true);
    assert.ok(promoted.san.includes(`=${piece.toUpperCase()}`));
  }

  // Capture promotion for Black pawn on a2 capturing White Rook on b1
  const blackPromoFen = '4k3/8/8/8/8/8/p7/1R2K3 b - - 0 1';
  assert.equal(isPromotionRequired(blackPromoFen, 'a2', 'b1'), true);
  const blackQueen = executeChessMove(blackPromoFen, { from: 'a2', to: 'b1', promotion: 'q' });
  assert.equal(blackQueen.ok, true);
  assert.equal(blackQueen.captured, 'r');
  assert.ok(blackQueen.san.startsWith('axb1=Q'));

  // Disallow King promotion
  const invalidKingPromo = executeChessMove(promoFen, { from: 'e7', to: 'e8', promotion: 'k' as any });
  assert.equal(invalidKingPromo.ok, false);
});

test('chessEngine detects checkmate (Fools Mate)', () => {
  let fen = INITIAL_FEN;
  fen = executeChessMove(fen, { from: 'f2', to: 'f3' }).fen;
  fen = executeChessMove(fen, { from: 'e7', to: 'e5' }).fen;
  fen = executeChessMove(fen, { from: 'g2', to: 'g4' }).fen;
  const mate = executeChessMove(fen, { from: 'd8', to: 'h4' });
  assert.equal(mate.ok, true);
  assert.equal(mate.isCheckmate, true);
  assert.equal(mate.status, 'checkmate');
  assert.equal(mate.winnerColor, 'b');
});

test('chessEngine detects stalemate accurately', () => {
  // Classic stalemate: Black Kh8, White Kf7, White Qb1 -> Qg6 is stalemate
  const fen = '7k/5K2/8/8/8/8/8/1Q6 w - - 0 1';
  const res = executeChessMove(fen, { from: 'b1', to: 'g6' });
  assert.equal(res.ok, true);
  assert.equal(res.isStalemate, true);
  assert.equal(res.status, 'stalemate');
  assert.equal(res.winnerColor, 'draw');
});

test('pickComputerMove returns strictly legal moves for Easy, Medium, and Hard', () => {
  for (const level of ['Easy', 'Medium', 'Hard'] as const) {
    const aiMove = pickComputerMove(INITIAL_FEN, level);
    assert.ok(aiMove !== null);
    const legal = getLegalMovesForSquare(INITIAL_FEN, aiMove!.from as any);
    assert.equal(legal.some((m) => m.to === aiMove!.to), true);
  }
});

test('extractCapturedMaterial computes exact captured counts and material advantage', () => {
  // Position where Black is missing Queen and White is missing a Pawn
  const fen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQKBNR w KQkq - 0 1';
  const mat = extractCapturedMaterial(fen);
  assert.deepEqual(mat.capturedByWhite, ['q']);
  assert.deepEqual(mat.capturedByBlack, ['p']);
  assert.equal(mat.whiteAdvantage, 8);
});

test('buildUsername and buildInviteCode generate deterministic non-empty identifiers', () => {
  const uname = buildUsername('Shishir Patel', 'userXYZ1234');
  assert.equal(uname, 'shishir_patel_1234');
  const code = buildInviteCode('userXYZ1234');
  assert.match(code, /^NXR-[A-Z0-9]{5}$/);
});
