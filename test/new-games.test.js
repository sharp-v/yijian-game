import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BOARD_SIZE,
  FLEET,
  allSunk,
  createFleet,
  fireAt,
  shipCells,
} from '../src/games/battleship.js'
import { isSolved, solvedLights, toggleAt, neighbors } from '../src/games/lightsout.js'
import { createSecret, scoreGuess, validGuess } from '../src/games/mastermind.js'
import {
  PEG_CENTER,
  createPegBoard,
  isPegSolved,
  pegCount,
  pegJump,
  validPegMoves,
} from '../src/games/pegsolitaire.js'

function seeded(seed) {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

test('Battleship places five ships inside the grid without overlapping', () => {
  const fleet = createFleet(seeded(7))
  assert.equal(fleet.ships.length, FLEET.length)
  assert.deepEqual(
    fleet.ships.map((ship) => ship.size).sort((a, b) => a - b),
    FLEET.map((ship) => ship.size).sort((a, b) => a - b),
  )
  const occupied = new Set()
  for (const ship of fleet.ships) {
    for (const { row, col } of ship.cells) {
      assert.ok(row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE)
      const key = `${row}:${col}`
      assert.equal(occupied.has(key), false)
      occupied.add(key)
    }
  }
})

test('Battleship rejects ships outside the grid and duplicate shots', () => {
  assert.equal(shipCells(9, 8, 3, true), null)
  const fleet = createFleet(seeded(11))
  const ship = fleet.ships[0]
  const cell = ship.cells[0]
  const first = fireAt(fleet, cell.row, cell.col)
  assert.equal(first.ok, true)
  assert.equal(first.hit, true)
  const again = fireAt(fleet, cell.row, cell.col)
  assert.equal(again.ok, false)
})

test('Battleship sinks a ship and detects a won fleet', () => {
  const fleet = createFleet(seeded(19))
  for (const ship of fleet.ships) {
    for (const cell of ship.cells) fireAt(fleet, cell.row, cell.col)
  }
  assert.equal(allSunk(fleet), true)
})

test('Lights Out toggles the cross and detects a solved board', () => {
  const start = solvedLights()
  const next = toggleAt(start, 12)
  assert.equal(next[12], true)
  assert.equal(next.filter(Boolean).length, 5)
  assert.deepEqual(neighbors(12), [12, 7, 17, 11, 13])
  assert.equal(isSolved(start), true)
  assert.equal(isSolved(next), false)
  assert.equal(isSolved(toggleAt(next, 12)), true)
})

test('Mastermind scores exact and colour-only matches', () => {
  assert.deepEqual(scoreGuess([0, 1, 2, 3], [0, 1, 2, 3]), { black: 4, white: 0, positions: ['black', 'black', 'black', 'black'] })
  const partial = scoreGuess([0, 0, 1, 2], [0, 1, 0, 2])
  assert.equal(partial.black, 2)
  assert.equal(partial.white, 2)
  assert.equal(validGuess([0, 1, 2, 3]), true)
  assert.equal(validGuess([0, 1, 2]), false)
  assert.equal(createSecret(() => 0.9).length, 4)
})

test('Peg Solitaire starts from a valid cross and removes the jumped peg', () => {
  const board = createPegBoard()
  assert.equal(pegCount(board), 32)
  assert.equal(board[PEG_CENTER][PEG_CENTER], 0)
  const moves = validPegMoves(board)
  assert.equal(moves.length, 4)
  const after = pegJump(board, moves[0])
  assert.equal(pegCount(after), 31)
  assert.equal(isPegSolved(after), false)
})
