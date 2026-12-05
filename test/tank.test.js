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

test('tank level 3 includes a boss', () => {
  const state = createTankGame({ level: 3 })
  const boss = state.enemies.find((enemy) => enemy.boss)
  assert.ok(boss)
  assert.equal(boss.hp, 12)
  assert.equal(boss.maxHp, 12)
})

test('tank pickups grant rapid fire and shield', () => {
  const state = running()
  state.pickups = [{
    x: state.player.x,
    y: state.player.y,
    w: 16,
    h: 16,
    type: 'rapid',
    ttl: 5,
  }]
  stepTankGame(state, {}, 0.01)
  assert.ok(state.player.rapid > 0)
  assert.equal(state.pickups.length, 0)

  state.player.shield = 3
  state.bullets = [{
    x: state.player.x + 4,
    y: state.player.y + 4,
    w: 6,
    h: 6,
    vx: 0,
    vy: 0,
    owner: 'enemy',
  }]
  stepTankGame(state, {}, 0.01)
  assert.equal(state.player.lives, 3)
  assert.equal(state.player.shield, 0)
})
