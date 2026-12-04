import assert from 'node:assert/strict'
import test from 'node:test'
import {
  allLegalMoves,
  applyChessMove,
  chooseChessMove,
  createChessGame,
  isCheckmate,
  isInCheck,
  legalMoves,
  squareName,
} from '../src/games/chess.js'

function move(state, fromRow, fromCol, toRow, toCol) {
  return applyChessMove(state, { row: fromRow, col: fromCol }, { row: toRow, col: toCol })
}

test('Chess starts with twenty legal moves and pawn double steps', () => {
  const state = createChessGame()
  assert.equal(allLegalMoves(state).length, 20)
  assert.equal(squareName(6, 4), 'e2')
  const pawnMoves = legalMoves(state, 6, 4)
  assert.deepEqual(
    pawnMoves.map((item) => squareName(item.row, item.col)).sort(),
    ['e3', 'e4'],
  )
})

test('Chess detects checkmate with the fool’s mate', () => {
  let state = createChessGame()
  state = move(state, 6, 5, 5, 5)
  state = move(state, 1, 4, 3, 4)
  state = move(state, 6, 6, 4, 6)
  state = move(state, 0, 3, 4, 7)
  assert.equal(isInCheck(state.board, 'w'), true)
  assert.equal(isCheckmate(state), true)
})

test('Chess allows castling and moves the rook', () => {
  const state = createChessGame()
  state.board = Array.from({ length: 8 }, () => Array(8).fill(null))
  state.board[7][4] = 'K'
  state.board[7][7] = 'R'
  state.board[0][4] = 'k'
  state.castling = { wK: true, wQ: false, bK: false, bQ: false }
  state.turn = 'w'
  const castle = legalMoves(state, 7, 4).find((item) => item.col === 6)
  assert.ok(castle)
  const next = move(state, 7, 4, 7, 6)
  assert.equal(next.board[7][6], 'K')
  assert.equal(next.board[7][5], 'R')
  assert.equal(next.board[7][7], null)
})

test('Chess handles en passant and promotion', () => {
  const state = createChessGame()
  state.board = Array.from({ length: 8 }, () => Array(8).fill(null))
  state.board[1][4] = 'p'
  state.board[3][3] = 'P'
  state.board[7][4] = 'K'
  state.board[0][4] = 'k'
  state.turn = 'b'
  let next = move(state, 1, 4, 3, 4)
  assert.deepEqual(next.enPassant, { row: 2, col: 4 })
  next = move(next, 3, 3, 2, 4)
  assert.equal(next.board[3][4], null)
  assert.equal(next.board[2][4], 'P')

  const promotion = createChessGame()
  promotion.board = Array.from({ length: 8 }, () => Array(8).fill(null))
  promotion.board[1][0] = 'P'
  promotion.board[7][4] = 'K'
  promotion.board[0][7] = 'k'
  promotion.turn = 'w'
  const promoted = move(promotion, 1, 0, 0, 0)
  assert.equal(promoted.board[0][0], 'Q')
})

test('Chess AI returns a legal move', () => {
  const state = createChessGame()
  const choice = chooseChessMove(state, () => 0)
  assert.ok(choice)
  assert.ok(allLegalMoves(state).some((moveItem) => moveItem.from.row === choice.from.row && moveItem.from.col === choice.from.col))
})
