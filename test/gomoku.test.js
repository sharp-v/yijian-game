import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BLACK,
  BOARD_SIZE,
  EMPTY,
  WHITE,
  checkWin,
  chooseAIMove,
  createBoard,
  findImmediateWin,
  forbiddenPoints,
  isBoardFull,
  isForbiddenMove,
} from '../src/games/gomoku.js'

function put(board, row, col, player) {
  board[row][col] = player
}

test('five in a row is detected horizontally, vertically and diagonally', () => {
  const horizontal = createBoard()
  for (let col = 3; col < 8; col += 1) put(horizontal, 7, col, BLACK)
  assert.equal(checkWin(horizontal, 7, 5, BLACK)?.length, 5)

  const vertical = createBoard()
  for (let row = 2; row < 7; row += 1) put(vertical, row, 4, WHITE)
  assert.equal(checkWin(vertical, 4, 4, WHITE)?.length, 5)

  const diagonal = createBoard()
  for (let i = 0; i < 5; i += 1) put(diagonal, i + 2, i + 3, BLACK)
  assert.equal(checkWin(diagonal, 4, 5, BLACK)?.length, 5)

  const antiDiagonal = createBoard()
  for (let i = 0; i < 5; i += 1) put(antiDiagonal, 8 - i, i + 2, WHITE)
  assert.equal(checkWin(antiDiagonal, 6, 4, WHITE)?.length, 5)
})

test('four in a row is not a win and a full board is detected', () => {
  const board = createBoard()
  for (let col = 0; col < 4; col += 1) put(board, 0, col, BLACK)
  assert.equal(checkWin(board, 0, 1, BLACK), null)

  const full = createBoard()
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) full[row][col] = (row + col) % 2 === 0 ? BLACK : WHITE
  }
  assert.equal(isBoardFull(full), true)
})

test('AI takes an immediate win', () => {
  const board = createBoard()
  for (let col = 3; col <= 6; col += 1) put(board, 7, col, WHITE)
  const move = chooseAIMove(board, WHITE, 'normal')
  assert.ok(move)
  assert.equal(move.row, 7)
  assert.ok(move.col === 2 || move.col === 7)
})

test('AI blocks an immediate loss', () => {
  const board = createBoard()
  for (let col = 3; col <= 6; col += 1) put(board, 7, col, BLACK)
  const move = chooseAIMove(board, WHITE, 'normal')
  assert.ok(move)
  assert.equal(move.row, 7)
  assert.ok(move.col === 2 || move.col === 7)
})

test('immediate win search ignores occupied intersections', () => {
  const board = createBoard()
  for (let col = 3; col <= 6; col += 1) put(board, 2, col, BLACK)
  board[2][2] = WHITE
  const move = findImmediateWin(board, BLACK)
  assert.equal(move?.row, 2)
  assert.equal(move?.col, 7)
})

test('AI never returns an occupied cell', () => {
  const board = createBoard()
  board[7][7] = BLACK
  board[7][8] = WHITE
  board[6][7] = WHITE
  const move = chooseAIMove(board, BLACK, 'hard')
  assert.ok(move)
  assert.equal(board[move.row][move.col], EMPTY)
})

test('black overline is forbidden but an exact five is a win', () => {
  const five = createBoard()
  for (let col = 3; col <= 6; col += 1) put(five, 7, col, BLACK)
  assert.equal(isForbiddenMove(five, 7, 7, BLACK), false)

  const overline = createBoard()
  for (let col = 2; col <= 6; col += 1) put(overline, 7, col, BLACK)
  assert.equal(isForbiddenMove(overline, 7, 7, BLACK), 'overline')
})

test('black double-three and double-four are forbidden', () => {
  const doubleThree = createBoard()
  put(doubleThree, 7, 5, BLACK)
  put(doubleThree, 7, 6, BLACK)
  put(doubleThree, 5, 7, BLACK)
  put(doubleThree, 6, 7, BLACK)
  assert.equal(isForbiddenMove(doubleThree, 7, 7, BLACK), 'double-three')

  const doubleFour = createBoard()
  put(doubleFour, 7, 4, BLACK)
  put(doubleFour, 7, 5, BLACK)
  put(doubleFour, 7, 6, BLACK)
  put(doubleFour, 4, 7, BLACK)
  put(doubleFour, 5, 7, BLACK)
  put(doubleFour, 6, 7, BLACK)
  assert.equal(isForbiddenMove(doubleFour, 7, 7, BLACK), 'double-four')

  assert.equal(forbiddenPoints(doubleThree, BLACK).get('7,7'), 'double-three')
})

test('white has no forbidden moves and master AI returns a legal point', () => {
  const board = createBoard()
  board[7][5] = BLACK
  board[7][6] = BLACK
  board[5][7] = BLACK
  board[6][7] = BLACK
  assert.equal(isForbiddenMove(board, 7, 7, WHITE), false)

  const move = chooseAIMove(board, WHITE, 'master')
  assert.ok(move)
  assert.equal(board[move.row][move.col], EMPTY)
})
