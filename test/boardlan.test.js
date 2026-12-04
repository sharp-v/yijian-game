import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CONNECT4_ONE,
  CONNECT4_TWO,
  checkWin,
  chooseAIMove as chooseConnectMove,
  createBoard as createConnectBoard,
  dropDisc,
  isBoardFull,
  validMoves,
} from '../src/games/connect4.js'
import {
  REVERSI_BLACK,
  REVERSI_WHITE,
  chooseAIMove as chooseReversiMove,
  createBoard as createReversiBoard,
  getLegalMoves,
  getScore,
  isGameOver,
  placeDisc,
} from '../src/games/reversi.js'

test('connect four drops discs to the lowest empty row', () => {
  const board = createConnectBoard()
  const first = dropDisc(board, 3, CONNECT4_ONE)
  assert.deepEqual(first, { row: 5, col: 3, player: CONNECT4_ONE })
  const second = dropDisc(board, 3, CONNECT4_TWO)
  assert.equal(second.row, 4)
  assert.equal(validMoves(board).includes(3), true)
  assert.equal(board[5][3], CONNECT4_ONE)
})

test('connect four recognises vertical and horizontal wins', () => {
  const vertical = createConnectBoard()
  for (let i = 0; i < 4; i += 1) dropDisc(vertical, 2, CONNECT4_ONE)
  const verticalLine = checkWin(vertical, 2, 2, CONNECT4_ONE)
  assert.equal(verticalLine.length, 4)

  const horizontal = createConnectBoard()
  for (let col = 0; col < 4; col += 1) dropDisc(horizontal, col, CONNECT4_TWO)
  const horizontalLine = checkWin(horizontal, 5, 1, CONNECT4_TWO)
  assert.equal(horizontalLine.length, 4)
  assert.equal(isBoardFull(horizontal), false)
})

test('connect four AI takes an immediate winning move', () => {
  const board = createConnectBoard()
  for (let col = 0; col < 3; col += 1) dropDisc(board, col, CONNECT4_ONE)
  const move = chooseConnectMove(board, CONNECT4_ONE, 'normal')
  assert.equal(move, 3)
})

test('reversi starts with four discs and four legal black moves', () => {
  const board = createReversiBoard()
  const score = getScore(board)
  assert.deepEqual(score, { black: 2, white: 2 })
  assert.equal(getLegalMoves(board, REVERSI_BLACK).length, 4)
  assert.equal(isGameOver(board, REVERSI_BLACK), false)
})

test('reversi flips discs after a legal move', () => {
  const board = createReversiBoard()
  const result = placeDisc(board, 2, 3, REVERSI_BLACK)
  assert.ok(result)
  assert.ok(result.flips.length >= 1)
  const score = getScore(board)
  assert.ok(score.black > 2)
  assert.ok(score.white < 2)
})

test('reversi AI returns a legal move', () => {
  const board = createReversiBoard()
  const move = chooseReversiMove(board, REVERSI_BLACK, 'normal')
  assert.ok(move)
  const legal = getLegalMoves(board, REVERSI_BLACK)
  assert.ok(legal.some((item) => item.row === move.row && item.col === move.col))
})
