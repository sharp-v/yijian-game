import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TETRIS_COLS,
  TETRIS_ROWS,
  TETROMINOES,
  createGame as createTetris,
  emptyBoard,
  holdPiece,
  lockPiece,
  move,
  rotate,
  spawnPiece,
} from '../src/games/tetris.js'
import {
  isSolved,
  movableIndexes,
  moveTile,
  shufflePuzzle,
  solvedPuzzle,
} from '../src/games/fifteen.js'
import {
  BREAKOUT_WIDTH,
  createBricks,
  createGame as createBreakout,
  launchBall,
  stepGame,
} from '../src/games/breakout.js'

test('tetris exposes seven pieces and a 10x20 board', () => {
  assert.equal(Object.keys(TETROMINOES).length, 7)
  assert.equal(TETRIS_COLS, 10)
  assert.equal(TETRIS_ROWS, 20)
  const game = createTetris(() => 0.3)
  assert.equal(game.board.length, 20)
  assert.ok(game.active)
  assert.equal(game.next.length, 3)
})

test('tetris moves, rotates and clears a full row', () => {
  const game = createTetris(() => 0.3)
  const startX = game.active.x
  assert.equal(move(game, -1, 0), true)
  assert.equal(game.active.x, startX - 1)
  assert.equal(rotate(game, 1), true)

  const clearGame = createTetris(() => 0.3)
  clearGame.board = emptyBoard()
  clearGame.board[19] = Array(TETRIS_COLS).fill(0)
  for (let x = 4; x < TETRIS_COLS; x += 1) clearGame.board[19][x] = 'T'
  clearGame.active = spawnPiece('I', 0, 18)
  const result = lockPiece(clearGame)
  assert.equal(result.cleared, 1)
  assert.equal(clearGame.lines, 1)
  assert.equal(clearGame.score, 100)
})

test('tetris hold swaps the active piece once per drop', () => {
  const game = createTetris(() => 0.3)
  const first = game.active.type
  assert.equal(holdPiece(game), true)
  assert.equal(game.hold, first)
  assert.equal(holdPiece(game), false)
})

test('fifteen puzzle starts solved and only blank neighbours move', () => {
  const solved = solvedPuzzle()
  assert.equal(isSolved(solved), true)
  assert.deepEqual(movableIndexes(solved).sort((a, b) => a - b), [11, 14])
  const moved = moveTile(solved, 14)
  assert.ok(moved)
  assert.equal(isSolved(moved), false)
  assert.equal(moveTile(solved, 0), null)
})

test('fifteen shuffle stays solvable and is not solved', () => {
  const shuffled = shufflePuzzle(() => 0.41, 80)
  assert.equal(shuffled.length, 16)
  assert.equal(new Set(shuffled).size, 16)
  assert.equal(shuffled.includes(0), true)
  assert.equal(isSolved(shuffled), false)
})

test('breakout creates a brick field and launches the ball', () => {
  const bricks = createBricks(1)
  assert.equal(bricks.length, 40)
  assert.equal(bricks.every((brick) => brick.alive), true)
  const game = createBreakout(1)
  assert.equal(game.state, 'ready')
  assert.equal(game.ball.stuck, true)
  launchBall(game)
  assert.equal(game.state, 'playing')
  assert.equal(game.ball.stuck, false)
})

test('breakout bounces the ball off the paddle', () => {
  const game = createBreakout(1)
  game.state = 'playing'
  game.ball.stuck = false
  game.ball.x = game.paddle.x + game.paddle.w / 2
  game.ball.y = game.paddle.y - game.ball.r
  game.ball.vx = 0
  game.ball.vy = 220
  stepGame(game, 0.016, 0)
  assert.ok(game.ball.vy < 0)
})

test('breakout keeps the ball inside the side walls', () => {
  const game = createBreakout(1)
  game.state = 'playing'
  game.ball.stuck = false
  game.ball.x = 4
  game.ball.y = 180
  game.ball.vx = -300
  game.ball.vy = -100
  stepGame(game, 0.033, 0)
  assert.ok(game.ball.x >= game.ball.r)
  assert.ok(game.ball.vx > 0)
  assert.ok(game.ball.x <= BREAKOUT_WIDTH)
})
