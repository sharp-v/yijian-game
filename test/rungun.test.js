import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createRunGun,
  startRunGun,
  stepRunGun,
} from '../src/games/rungun.js'

function running() {
  const state = createRunGun()
  startRunGun(state)
  return state
}

test('run-gun player jumps and lands', () => {
  const state = running()
  const ground = state.player.y
  stepRunGun(state, { jump: true }, 0.05)
  assert.ok(state.player.y < ground)
  for (let i = 0; i < 80; i += 1) stepRunGun(state, {}, 1 / 60)
  assert.equal(state.player.onGround, true)
})

test('run-gun shooting fires in the facing direction', () => {
  const state = running()
  state.player.cooldown = 0
  stepRunGun(state, { shoot: true }, 1 / 60)
  assert.equal(state.bullets.length, 1)
  assert.equal(state.bullets[0].owner, 'player')
  assert.ok(state.bullets[0].vx > 0)
})

test('run-gun bullet kills an enemy and scores', () => {
  const state = running()
  state.enemies = [{
    x: state.player.x + 60,
    y: state.player.y,
    w: 20,
    h: 28,
    vy: 0,
    onGround: true,
    dir: 1,
    cooldown: 99,
    hp: 1,
    id: 999,
  }]
  state.player.cooldown = 0
  for (let i = 0; i < 20; i += 1) stepRunGun(state, { shoot: true }, 1 / 60)
  assert.equal(state.kills, 1)
  assert.ok(state.score >= 100)
})

test('run-gun enemy bullet costs a life', () => {
  const state = running()
  state.bullets = [{
    x: state.player.x + 2,
    y: state.player.y + 8,
    w: 5,
    h: 5,
    vx: 0,
    vy: 0,
    owner: 'enemy',
  }]
  stepRunGun(state, {}, 1 / 60)
  assert.equal(state.player.lives, 2)
})

test('run-gun level 3 includes a boss', () => {
  const state = createRunGun({ level: 3 })
  const boss = state.enemies.find((enemy) => enemy.boss)
  assert.ok(boss)
  assert.equal(boss.hp, 16)
  assert.equal(boss.maxHp, 16)
})

test('run-gun pickups restore life and grant rapid fire', () => {
  const state = running()
  state.player.lives = 2
  state.pickups = [{
    x: state.player.x,
    y: state.player.y,
    w: 16,
    h: 16,
    type: 'life',
    ttl: 5,
  }]
  stepRunGun(state, {}, 0.01)
  assert.equal(state.player.lives, 3)
  assert.equal(state.pickups.length, 0)

  state.pickups = [{
    x: state.player.x,
    y: state.player.y,
    w: 16,
    h: 16,
    type: 'rapid',
    ttl: 5,
  }]
  stepRunGun(state, {}, 0.01)
  assert.ok(state.player.rapid > 0)
})
