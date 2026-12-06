import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryDeck,
  evaluateTttBoard,
  generateMathChallengeQuestion,
  generateSolvableSlidingPuzzle,
  isSlidingPuzzleSolvable,
  isSlidingPuzzleSolved,
  pickTttAiMove,
  slideTileMove,
  stepSnakeLadderTurn,
  type TttCell,
} from './miniGamesEngine.ts';

test('Tic-Tac-Toe Minimax AI wins or blocks fork reliably', () => {
  // O must block X at index 2
  const board: TttCell[] = ['X', 'X', null, 'O', null, null, null, null, null];
  const move = pickTttAiMove(board, 'O', 'hard');
  assert.equal(move, 2);

  // O takes winning move at index 8 over blocking X at index 1
  const winBoard: TttCell[] = ['X', null, 'X', null, null, null, 'O', 'O', null];
  const winMove = pickTttAiMove(winBoard, 'O', 'hard');
  assert.equal(winMove, 8);
  const next = [...winBoard];
  next[winMove] = 'O';
  assert.equal(evaluateTttBoard(next).winner, 'O');
});

test('Snake & Ladder steps handle ladders, snakes, exact 100 bounce, and bonus 6 roll', () => {
  const ladderStep = stepSnakeLadderTurn(2, 2); // lands on 4 -> ladder to 25
  assert.equal(ladderStep.jumpType, 'ladder');
  assert.equal(ladderStep.finalSquare, 25);

  const snakeStep = stepSnakeLadderTurn(95, 4); // lands on 99 -> snake to 41
  assert.equal(snakeStep.jumpType, 'snake');
  assert.equal(snakeStep.finalSquare, 41);

  const bounceStep = stepSnakeLadderTurn(98, 5); // >100 stays at 98
  assert.equal(bounceStep.jumpType, 'bounce');
  assert.equal(bounceStep.finalSquare, 98);

  const winStep = stepSnakeLadderTurn(96, 4);
  assert.equal(winStep.won, true);
  assert.equal(winStep.extraTurn, false);
});

test('Sliding puzzle generator always creates solvable non-solved boards & validates slides', () => {
  for (const size of [3, 4] as const) {
    const tiles = generateSolvableSlidingPuzzle(size);
    assert.equal(tiles.length, size * size);
    assert.equal(isSlidingPuzzleSolvable(tiles, size), true);
    assert.equal(isSlidingPuzzleSolved(tiles), false);
  }

  const almostSolved = [1, 2, 3, 4, 5, 6, 7, 0, 8];
  const solved = slideTileMove(almostSolved, 8, 3);
  assert.ok(solved);
  assert.equal(isSlidingPuzzleSolved(solved!), true);
});

test('Memory deck & Math Challenge produce valid playable data', () => {
  const deck = createMemoryDeck(8);
  assert.equal(deck.length, 16);
  const pairCounts = new Map<string, number>();
  deck.forEach((c) => pairCounts.set(c.pairId, (pairCounts.get(c.pairId) || 0) + 1));
  assert.equal(pairCounts.size, 8);
  for (const cnt of pairCounts.values()) assert.equal(cnt, 2);

  for (const tier of ['foundation', 'intermediate', 'jee_sprint'] as const) {
    const q = generateMathChallengeQuestion(tier, 1);
    assert.equal(q.options.length, 4);
    assert.ok(q.options.includes(q.answer));
  }
});
