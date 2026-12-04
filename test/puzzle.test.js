import test from 'node:test'
import assert from 'node:assert/strict'
import {
  countSolutions,
  createSolvedBoard,
  findConflicts,
  generatePuzzle,
  isSolved,
  solveBoard,
} from '../src/games/sudoku.js'
import {
  TIC_O,
  TIC_X,
  checkWin,
  chooseAIMove,
  createBoard as createTicBoard,
  isFull,
} from '../src/games/tictactoe.js'

test('sudoku creates a valid solved grid', () => {
  const board = createSolvedBoard(() => 0.37)
  assert.equal(board.length, 9)
  assert.equal(isSolved(board), true)
  assert.equal(findConflicts(board).size, 0)
})

test('sudoku generated puzzle has one solution and can be solved', () => {
  const { puzzle, solution, givens } = generatePuzzle('easy', () => 0.37)
  assert.ok(givens >= 40)
  assert.equal(countSolutions(puzzle), 1)
  assert.equal(isSolved(solution), true)
  const solved = solveBoard(puzzle)
  assert.ok(solved)
  assert.equal(isSolved(solved), true)
})

test('sudoku marks duplicate values as conflicts', () => {
  const board = createSolvedBoard(() => 0.2)
  board[0][0] = board[0][1]
  const conflicts = findConflicts(board)
  assert.ok(conflicts.size >= 2)
})

test('tic tac toe recognises a win and a full board', () => {
  const board = createTicBoard()
  board[0] = TIC_X
  board[1] = TIC_X
  board[2] = TIC_X
  const win = checkWin(board)
  assert.equal(win.player, TIC_X)
  assert.deepEqual(win.line, [0, 1, 2])
  assert.equal(isFull(board), false)
  const full = Array(9).fill(TIC_X)
  assert.equal(isFull(full), true)
})

test('tic tac toe hard AI blocks an immediate line', () => {
  const board = createTicBoard()
  board[0] = TIC_X
  board[1] = TIC_X
  const move = chooseAIMove(board, TIC_O, 'hard')
  assert.equal(move, 2)
})
