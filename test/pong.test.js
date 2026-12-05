import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createPongGame,
  startPong,
  stepPong,
  togglePongMode,
} from '../src/games/pong.js'

function running(options) {
  const state = createPongGame(options)
  startPong(state)
  return state
}

test('Pong starts a serve and bounces off the left paddle', () => {
  const state = running()
  assert.notEqual(state.ball.vx, 0)
  const paddle = state.paddle.left
  state.ball.x = paddle.x + paddle.w + 1
  state.ball.y = paddle.y + paddle.h / 2
  state.ball.vx = -420
  state.ball.vy = 0
  stepPong(state, {}, 0.02)
  assert.ok(state.ball.vx > 0)
  assert.ok(state.rally >= 1)
})

test('Pong awards points and wins at the target score', () => {
  const state = running({ target: 1 })
  state.ball.x = state.width + 20
  state.ball.vx = 420
  stepPong(state, {}, 0.016)
  assert.equal(state.score.left, 1)
  assert.equal(state.status, 'over')
  assert.equal(state.winner, 'left')
})

test('Pong two-player mode moves each paddle independently', () => {
  const state = running({ mode: 'ai' })
  assert.equal(togglePongMode(state).mode, 'ai')
  const local = createPongGame({ mode: 'local' })
  startPong(local)
  const leftY = local.paddle.left.y
  const rightY = local.paddle.right.y
  stepPong(local, { leftDown: true, rightUp: true }, 0.1)
  assert.ok(local.paddle.left.y > leftY)
  assert.ok(local.paddle.right.y < rightY)
})

test('Pong AI tracks an incoming ball', () => {
  const state = running({ mode: 'ai' })
  state.ball.x = state.width - 100
  state.ball.y = 20
  state.ball.vx = 420
  state.ball.vy = 0
  const before = state.paddle.right.y
  for (let i = 0; i < 30; i += 1) stepPong(state, {}, 1 / 60)
  assert.ok(state.paddle.right.y < before)
})
