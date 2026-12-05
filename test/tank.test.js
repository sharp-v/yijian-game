import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createTankGame,
  startTankGame,
  stepTankGame,
  tankShoot,
} from '../src/games/tank.js'

function running() {
  const state = createTankGame()
  startTankGame(state)
  return state
}

test('tank player moves and is blocked by walls', () => {
  const state = running()
  const startY = state.player.y
  stepTankGame(state, { up: true }, 0.1)
  assert.ok(state.player.y < startY)
  const wall = state.walls[0]
  state.player.x = wall.x
  state.player.y = wall.y + wall.h + 2
  const before = state.player.y
  stepTankGame(state, { up: true }, 0.2)
  assert.ok(state.player.y >= before - 30)
})

test('tank shooting creates a player bullet', () => {
  const state = running()
  state.player.cooldown = 0
  tankShoot(state)
  assert.equal(state.bullets.length, 1)
  assert.equal(state.bullets[0].owner, 'player')
})

test('tank bullet destroys an enemy and scores', () => {
  const state = running()
  state.walls = []
  const enemy = {
    x: state.player.x + state.player.w / 2 - 11,
    y: state.player.y - 40,
    w: 22,
    h: 22,
    dir: 'down',
    cooldown: 99,
    hp: 1,
    speed: 50,
    id: 999,
  }
  state.enemies = [enemy]
  state.player.dir = 'up'
  state.player.cooldown = 0
  tankShoot(state)
  for (let i = 0; i < 30; i += 1) stepTankGame(state, {})
  assert.equal(state.kills, 1)
  assert.ok(state.score >= 100)
})

test('tank base damage can end the game', () => {
  const state = running()
  state.base.hp = 1
  state.bullets = [{
    x: state.base.x + 10,
    y: state.base.y + 10,
    w: 6,
    h: 6,
    vx: 0,
    vy: 0,
    owner: 'enemy',
  }]
  stepTankGame(state, {}, 0.01)
  assert.equal(state.base.hp, 0)
  assert.equal(state.status, 'over')
  assert.equal(state.cause, 'base')
})
