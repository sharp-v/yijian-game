import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SNAKE_BOOST_TICKS,
  createSnakeState,
  queueSnakeDirection,
  stepSnake,
} from '../src/games/snake.js'

function runningState(overrides = {}) {
  return {
    ...createSnakeState({ rng: () => 0 }),
    status: 'running',
    food: null,
    special: null,
    obstacles: [],
    ...overrides,
  }
}

test('snake wraps around the wall in wrap mode', () => {
  const state = runningState({
    snake: [{ x: 0, y: 5 }, { x: 1, y: 5 }],
    direction: 'left',
  })
  const { state: next, event } = stepSnake(state, () => 0)
  assert.equal(event, 'move')
  assert.deepEqual(next.snake[0], { x: 19, y: 5 })
})

test('snake crashes into the wall without wrap', () => {
  const state = runningState({
    wrap: false,
    snake: [{ x: 0, y: 5 }, { x: 1, y: 5 }],
    direction: 'left',
  })
  const { state: next, event } = stepSnake(state)
  assert.equal(event, 'crash')
  assert.equal(next.status, 'over')
  assert.equal(next.cause, 'wall')
})

test('snake crashes into a random obstacle', () => {
  const state = runningState({
    snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }],
    direction: 'right',
    obstacles: [{ x: 6, y: 5 }],
  })
  const { state: next, event } = stepSnake(state)
  assert.equal(event, 'crash')
  assert.equal(next.cause, 'obstacle')
})

test('eating food grows the snake and scores ten', () => {
  const state = runningState({
    snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }],
    direction: 'right',
    food: { x: 6, y: 5 },
  })
  const { state: next, event } = stepSnake(state, () => 0.5)
  assert.equal(event, 'eat')
  assert.equal(next.score, 10)
  assert.equal(next.foods, 1)
  assert.equal(next.snake.length, 3)
  assert.ok(next.food)
})

test('special food grants a score bonus and speed boost', () => {
  const state = runningState({
    snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }],
    direction: 'right',
    special: { x: 6, y: 5 },
  })
  const { state: next, event } = stepSnake(state)
  assert.equal(event, 'special')
  assert.equal(next.score, 35)
  assert.equal(next.boost, SNAKE_BOOST_TICKS)
  assert.equal(next.special, null)
})

test('obstacles spawn after the configured number of foods', () => {
  const state = runningState({
    snake: [{ x: 5, y: 5 }, { x: 4, y: 5 }],
    direction: 'right',
    food: { x: 6, y: 5 },
    foods: 2,
    nextObstacleAt: 3,
    obstaclesEnabled: true,
  })
  const { state: next, event } = stepSnake(state, () => 0)
  assert.equal(event, 'eat')
  assert.equal(next.obstacles.length, 1)
  assert.ok(next.nextObstacleAt > 3)
})

test('direction queue ignores reversal and caps at two turns', () => {
  const state = runningState({ direction: 'right', queue: [] })
  const reversed = queueSnakeDirection(state, 'left')
  assert.deepEqual(reversed.queue, [])
  const first = queueSnakeDirection(state, 'up')
  assert.deepEqual(first.queue, ['up'])
  const second = queueSnakeDirection({ ...first, direction: 'up' }, 'down')
  assert.deepEqual(second.queue, ['up'])
})
