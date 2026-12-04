import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BLACK,
  BOARD_SIZE,
  EMPTY,
  RED,
  applyMove,
  captureChain,
  chooseAIMove,
  countMaterial,
  createBoard,
  legalMoves,
  movesForCell,
  sideHasMoves,
} from '../src/games/checkers.js'

function emptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY))
}

test('initial checkers board has 12 pieces per side and legal moves', () => {
  const board = createBoard()
  const pieces = board.flat().filter(Boolean)
  assert.equal(pieces.filter((piece) => piece.side === RED).length, 12)
  assert.equal(pieces.filter((piece) => piece.side === BLACK).length, 12)
  assert.equal(legalMoves(board, RED).length, 7)
  assert.equal(legalMoves(board, BLACK).length, 7)
  assert.equal(sideHasMoves(board, RED), true)
})

test('captures are mandatory and remove the jumped piece', () => {
  const board = emptyBoard()
  board[5][2] = { side: RED, king: false, id: 'r' }
  board[4][3] = { side: BLACK, king: false, id: 'b' }
  const moves = movesForCell(board, 5, 2, RED)
  assert.equal(moves.length, 1)
  assert.deepEqual(moves[0].to, { row: 3, col: 4 })
  const next = applyMove(board, moves[0])
  assert.equal(next[4][3], EMPTY)
  assert.equal(next[3][4].side, RED)
  assert.equal(board[4][3].side, BLACK)
})

test('multi-jump chains and promotion to king', () => {
  const board = emptyBoard()
  board[5][2] = { side: RED, king: false, id: 'r' }
  board[4][3] = { side: BLACK, king: false, id: 'b1' }
  board[2][3] = { side: BLACK, king: false, id: 'b2' }
  const chain = captureChain(board, { row: 5, col: 2 })
  assert.equal(chain.length, 2)
  const first = applyMove(board, chain[0])
  const second = applyMove(first, chain[1])
  assert.equal(countMaterial(second, RED) > 0, true)

  const promoting = emptyBoard()
  promoting[1][2] = { side: RED, king: false, id: 'r2' }
  const promoted = applyMove(promoting, { from: { row: 1, col: 2 }, to: { row: 0, col: 3 }, capture: null })
  assert.equal(promoted[0][3].king, true)
})

test('AI returns a legal move at every difficulty', () => {
  const board = createBoard()
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const move = chooseAIMove(board, BLACK, difficulty)
    assert.ok(move)
    assert.ok(legalMoves(board, BLACK).some(
      (candidate) => candidate.from.row === move.from.row
        && candidate.from.col === move.from.col
        && candidate.to.row === move.to.row
        && candidate.to.col === move.to.col,
    ))
  }
})
