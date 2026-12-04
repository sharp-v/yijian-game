import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BLACK,
  RED,
  chooseAIMove,
  createInitialBoard,
  getAllLegalMoves,
  getStatus,
  findKing,
  isInCheck,
  makeMove,
  moveToChinese,
  otherSide,
  pseudoMovesFrom,
} from '../src/games/xiangqi.js'

function emptyBoard() {
  return Array.from({ length: 10 }, () => Array(9).fill(null))
}

function piece(type, side) {
  return { id: `${side}-${type}-test`, type, side }
}

test('initial position has 44 legal red moves and is not in check', () => {
  const board = createInitialBoard()
  const moves = getAllLegalMoves(board, RED)
  assert.equal(moves.length, 44)
  assert.equal(isInCheck(board, RED), false)
  assert.equal(getStatus(board, RED), 'normal')
})

test('horse is blocked by its leg', () => {
  const board = emptyBoard()
  board[5][4] = piece('H', RED)
  board[4][4] = piece('P', RED)
  const blocked = pseudoMovesFrom(board, 5, 4).map((move) => `${move.row},${move.col}`)
  assert.equal(blocked.includes('3,3'), false)
  assert.equal(blocked.includes('3,5'), false)
  board[4][4] = null
  const open = pseudoMovesFrom(board, 5, 4).map((move) => `${move.row},${move.col}`)
  assert.equal(open.includes('3,3'), true)
  assert.equal(open.includes('3,5'), true)
})

test('elephant eye blocks its diagonal', () => {
  const board = emptyBoard()
  board[7][4] = piece('E', RED)
  board[8][3] = piece('P', RED)
  const moves = pseudoMovesFrom(board, 7, 4).map((move) => `${move.row},${move.col}`)
  assert.equal(moves.includes('9,2'), false)
  assert.equal(moves.includes('9,6'), true)
})

test('cannon needs exactly one screen to capture', () => {
  const board = emptyBoard()
  board[5][0] = piece('C', RED)
  board[5][2] = piece('P', RED)
  board[5][4] = piece('R', BLACK)
  const moves = pseudoMovesFrom(board, 5, 0).map((move) => `${move.row},${move.col}`)
  assert.equal(moves.includes('5,1'), true)
  assert.equal(moves.includes('5,3'), false)
  assert.equal(moves.includes('5,4'), true)
})

test('kings may not face each other on an open file', () => {
  const board = emptyBoard()
  board[0][4] = piece('K', BLACK)
  board[9][4] = piece('K', RED)
  assert.equal(isInCheck(board, RED), true)
  assert.equal(isInCheck(board, BLACK), true)
  board[5][4] = piece('P', RED)
  assert.equal(isInCheck(board, RED), false)
  assert.equal(isInCheck(board, BLACK), false)
})

test('a back-rank mate is recognized as checkmate', () => {
  const board = emptyBoard()
  board[0][4] = piece('K', BLACK)
  board[0][3] = piece('R', BLACK)
  board[0][5] = piece('R', BLACK)
  board[1][4] = piece('R', RED)
  board[1][0] = piece('R', RED)
  board[9][4] = piece('K', RED)
  assert.equal(isInCheck(board, BLACK), true)
  assert.equal(getStatus(board, BLACK), 'checkmate')
  assert.equal(getAllLegalMoves(board, BLACK).length, 0)
})

test('Chinese move notation is readable', () => {
  const board = createInitialBoard()
  assert.equal(moveToChinese(board, { row: 7, col: 1 }, { row: 7, col: 4 }), '炮八平五')
  assert.equal(moveToChinese(board, { row: 9, col: 1 }, { row: 7, col: 2 }), '马八进七')
})

test('AI returns a legal move and both sides can play a short game', () => {
  const board = createInitialBoard()
  let side = RED
  for (let ply = 0; ply < 16; ply += 1) {
    const move = chooseAIMove(board, side, 'normal')
    assert.ok(move, `no move for ${side} at ply ${ply}`)
    assert.equal(board[move.from.row][move.from.col]?.side, side)
    const legal = getAllLegalMoves(board, side).some(
      (candidate) =>
        candidate.from.row === move.from.row &&
        candidate.from.col === move.from.col &&
        candidate.to.row === move.to.row &&
        candidate.to.col === move.to.col,
    )
    assert.equal(legal, true)
    makeMove(board, move.from, move.to)
    side = otherSide(side)
  }
  assert.ok(getAllLegalMoves(board, side).length > 0)
})

test('endgame positions load with both kings and no side already in check', async () => {
  const { createEndgameBoard, XIANGQI_ENDGAMES } = await import('../src/games/xiangqi-endgames.js')
  assert.ok(XIANGQI_ENDGAMES.length >= 3)
  for (const game of XIANGQI_ENDGAMES) {
    const board = createEndgameBoard(game.id)
    assert.ok(findKing(board, RED), `${game.id} red king`)
    assert.ok(findKing(board, BLACK), `${game.id} black king`)
    assert.equal(isInCheck(board, RED), false, `${game.id} red in check`)
    assert.equal(isInCheck(board, BLACK), false, `${game.id} black in check`)
    assert.equal(getStatus(board, RED), 'normal', `${game.id} status`)
  }
})
