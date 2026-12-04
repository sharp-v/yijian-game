import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addRandomTile,
  canMove,
  createEmptyBoard,
  createGame,
  emptyCells,
  hasWon,
  maxTile,
  move,
} from '../src/games/game2048.js'

test('a new game has two tiles', () => {
  const game = createGame(() => 0.5)
  assert.equal(game.board.flat().filter(Boolean).length, 2)
  assert.equal(game.score, 0)
})

test('left merge happens once per tile', () => {
  const board = [
    [2, 2, 2, 2],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]
  const result = move(board, 'left', () => 0, false)
  assert.deepEqual(result.board[0], [4, 4, 0, 0])
  assert.equal(result.gained, 8)
  assert.equal(result.moved, true)
})

test('right, up and down directions work', () => {
  const board = [
    [2, 0, 0, 2],
    [2, 0, 0, 2],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]
  assert.deepEqual(move(board, 'right', () => 0, false).board[0], [0, 0, 0, 4])
  assert.deepEqual(move(board, 'up', () => 0, false).board.map((row) => row[0]), [4, 0, 0, 0])
  assert.deepEqual(move(board, 'down', () => 0, false).board.map((row) => row[0]), [0, 0, 0, 4])
})

test('a move without change is reported as not moved', () => {
  const board = [
    [2, 4, 8, 16],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]
  const result = move(board, 'left', () => 0, false)
  assert.equal(result.moved, false)
})

test('spawning fills an empty cell with 2 or 4', () => {
  const board = createEmptyBoard()
  addRandomTile(board, () => 0)
  const values = board.flat().filter(Boolean)
  assert.equal(values.length, 1)
  assert.ok(values[0] === 2 || values[0] === 4)
  assert.equal(emptyCells(board).length, 15)
})

test('game over and win detection', () => {
  const full = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2],
  ]
  assert.equal(canMove(full), false)
  assert.equal(hasWon(full), false)
  full[0][0] = 1024
  full[0][1] = 1024
  assert.equal(canMove(full), true)
  full[0][1] = 2048
  assert.equal(hasWon(full), true)
  assert.equal(maxTile(full), 2048)
})
