export const TANK_ARENA = 640
export const TANK_TILE = 32

const TANK_SIZE = 22
const ENEMY_SIZE = 22
const PLAYER_SPEED = 132
const ENEMY_SPEED = 56
const BULLET_SPEED = 300
const PLAYER_COOLDOWN = 0.26
const ENEMY_COOLDOWN = 1.35
const PLAYER_LIVES = 3
const BASE_HP = 3
const MAX_LEVEL = 3

let nextId = 1

function id() {
  nextId += 1
  return nextId
}

function rect(x, y, w, h) {
  return { x, y, w, h }
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function makeWalls(level) {
  const walls = []
  const add = (x, y, w, h, type = 'brick', hp = 2) => walls.push({ ...rect(x, y, w, h), type, hp })
  // Player cover and base fort.
  add(64, 480, 96, 24)
  add(480, 480, 96, 24)
  add(256, 512, 128, 24)
  add(224, 544, 32, 32)
  add(384, 544, 32, 32)
  add(288, 560, 64, 32, 'steel')
  // Midfield bricks.
  add(128, 320, 64, 32)
  add(256, 288, 32, 64)
  add(352, 288, 32, 64)
  add(448, 320, 64, 32)
  add(224, 384, 64, 24)
  add(352, 384, 64, 24)
  // Extra cover scales slightly with level.
  if (level >= 2) {
    add(64, 224, 32, 96)
    add(544, 224, 32, 96)
    add(160, 128, 96, 24)
    add(384, 128, 96, 24)
  }
  if (level >= 3) {
    add(224, 192, 32, 64, 'steel')
    add(384, 192, 32, 64, 'steel')
    add(304, 96, 32, 64)
  }
  return walls
}

function makeBoss() {
  return {
    ...rect(TANK_ARENA / 2 - 20, 18, 40, 40),
    dir: 'down',
    cooldown: 1.2,
    hp: 12,
    maxHp: 12,
    speed: 34,
    boss: true,
    id: id(),
  }
}

export function createTankGame({ level = 1 } = {}) {
  const state = {
    arena: TANK_ARENA,
    level,
    score: 0,
    kills: 0,
    status: 'ready',
    player: {
      ...rect(TANK_ARENA / 2 - TANK_SIZE / 2, 456, TANK_SIZE, TANK_SIZE),
      dir: 'up',
      cooldown: 0,
      lives: PLAYER_LIVES,
      invulnerable: 0,
      rapid: 0,
      shield: 0,
    },
    enemies: [],
    bullets: [],
    pickups: [],
    walls: makeWalls(level),
    base: { ...rect(TANK_ARENA / 2 - 22, 604, 44, 28), hp: BASE_HP, maxHp: BASE_HP },
    spawnTimer: 0.8,
    enemiesToSpawn: 3 + level * 2,
    spawnSeq: 0,
    notice: '',
    cause: null,
  }
  if (level >= 3) state.enemies.push(makeBoss())
  return state
}

function spawnPickup(state, x, y, rng) {
  const types = ['rapid', 'shield', 'repair']
  const type = types[Math.floor(rng() * types.length)]
  state.pickups.push({
    ...rect(x, y, 16, 16),
    type,
    ttl: 12,
    id: id(),
  })
}

function collectPickup(state, pickup) {
  if (pickup.type === 'rapid') state.player.rapid = 8
  else if (pickup.type === 'shield') state.player.shield = 7
  else state.base.hp = Math.min(state.base.maxHp, state.base.hp + 1)
}

function collideWalls(state, box) {
  return state.walls.find((wall) => overlap(box, wall))
}

function movePlayer(state, dx, dy) {
  const player = state.player
  const next = { ...player, x: player.x + dx, y: player.y + dy }
  next.x = Math.max(0, Math.min(state.arena - next.w, next.x))
  next.y = Math.max(0, Math.min(state.arena - next.h, next.y))
  if (dx) next.dir = dx > 0 ? 'right' : 'left'
  if (dy) next.dir = dy > 0 ? 'down' : 'up'
  if (collideWalls(state, next)) return false
  if (overlap(next, state.base)) return false
  if (state.enemies.some((enemy) => overlap(next, enemy))) return false
  Object.assign(player, next)
  return true
}

function spawnBullet(state, owner, x, y, dir) {
  const vectors = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
  }
  const [vx, vy] = vectors[dir]
  state.bullets.push({
    id: id(),
    owner,
    x: x - 3,
    y: y - 3,
    w: 6,
    h: 6,
    vx: vx * BULLET_SPEED,
    vy: vy * BULLET_SPEED,
  })
}

function spawnBulletVector(state, owner, x, y, vx, vy) {
  const length = Math.hypot(vx, vy) || 1
  state.bullets.push({
    id: id(),
    owner,
    x: x - 3,
    y: y - 3,
    w: 6,
    h: 6,
    vx: (vx / length) * BULLET_SPEED,
    vy: (vy / length) * BULLET_SPEED,
  })
}

export function tankShoot(state) {
  if (state.status !== 'running' || state.player.cooldown > 0) return state
  const player = state.player
  const centerX = player.x + player.w / 2
  const centerY = player.y + player.h / 2
  spawnBullet(state, 'player', centerX, centerY, player.dir)
  state.player.cooldown = player.rapid > 0 ? 0.11 : PLAYER_COOLDOWN
  return state
}

function spawnEnemy(state) {
  if (state.enemiesToSpawn <= 0) return
  const lanes = [80, 192, 304, 416, 528]
  const x = lanes[Math.floor(Math.random() * lanes.length)] + Math.random() * 12
  state.enemies.push({
    ...rect(x, 16, ENEMY_SIZE, ENEMY_SIZE),
    dir: 'down',
    cooldown: 0.9 + Math.random() * 0.8,
    hp: 1,
    speed: ENEMY_SPEED + state.level * 8,
    id: id(),
  })
  state.enemiesToSpawn -= 1
  state.spawnSeq += 1
}

function enemyStep(state, enemy, dt, rng) {
  const baseCenter = state.base.x + state.base.w / 2
  const dx = baseCenter - (enemy.x + enemy.w / 2)
  const dy = state.base.y - (enemy.y + enemy.h)
  const speed = enemy.boss ? enemy.speed * 0.45 : enemy.speed
  let vx = Math.abs(dx) > (enemy.boss ? 60 : 12) ? Math.sign(dx) * speed * dt : 0
  let vy = dy > 10 ? speed * dt : 0
  enemy.dir = vx ? (vx > 0 ? 'right' : 'left') : 'down'
  const next = { ...enemy, x: enemy.x + vx, y: enemy.y + vy }
  if (!collideWalls(state, next) && next.y + next.h < state.arena) {
    enemy.x = next.x
    enemy.y = next.y
  } else if (vy) {
    // Slide sideways when a brick blocks the direct approach.
    const side = dx > 0 ? 1 : -1
    const slide = { ...enemy, x: enemy.x + side * speed * dt }
    if (!collideWalls(state, slide)) enemy.x = slide.x
  }
  enemy.cooldown -= dt
  if (enemy.cooldown <= 0 && enemy.y < state.base.y - 40) {
    const centerX = enemy.x + enemy.w / 2
    const centerY = enemy.y + enemy.h / 2
    if (enemy.boss) {
      spawnBulletVector(state, 'enemy', centerX, centerY, -0.42, 1)
      spawnBulletVector(state, 'enemy', centerX, centerY, 0, 1)
      spawnBulletVector(state, 'enemy', centerX, centerY, 0.42, 1)
      enemy.cooldown = 1.45 + rng() * 0.3
    } else {
      spawnBullet(state, 'enemy', centerX, centerY, 'down')
      enemy.cooldown = ENEMY_COOLDOWN + rng() * 0.6
    }
  }
}

function bulletHitWall(state, bullet) {
  const wall = state.walls.find((item) => overlap(bullet, item))
  if (!wall) return false
  if (wall.type === 'brick') {
    wall.hp -= 1
    if (wall.hp <= 0) state.walls = state.walls.filter((item) => item !== wall)
  }
  return true
}

function hurtPlayer(state) {
  const player = state.player
  if (player.invulnerable > 0) return
  if (player.shield > 0) {
    player.shield = 0
    player.invulnerable = 0.9
    return
  }
  player.lives -= 1
  player.invulnerable = 2
  if (player.lives <= 0) endGame(state, 'player')
}

function updatePickups(state, dt) {
  for (const pickup of state.pickups) {
    pickup.ttl -= dt
    if (pickup.ttl <= 0) pickup.dead = true
    else if (overlap(pickup, state.player)) {
      collectPickup(state, pickup)
      pickup.dead = true
      state.score += 25
    }
  }
  state.pickups = state.pickups.filter((pickup) => !pickup.dead)
}

function applyBullets(state, rng) {
  for (const bullet of state.bullets) {
    if (bullet.dead) continue
    bullet.x += bullet.vx * state.dt
    bullet.y += bullet.vy * state.dt
    if (bullet.x < 0 || bullet.y < 0 || bullet.x > state.arena || bullet.y > state.arena) {
      bullet.dead = true
      continue
    }
    if (bulletHitWall(state, bullet)) {
      bullet.dead = true
      continue
    }
    if (bullet.owner === 'player') {
      const enemy = state.enemies.find((item) => overlap(bullet, item))
      if (enemy) {
        enemy.hp -= 1
        bullet.dead = true
        if (enemy.hp <= 0) {
          state.enemies = state.enemies.filter((item) => item !== enemy)
          state.kills += 1
          if (enemy.boss) {
            state.score += 800
            state.notice = 'Boss 击破'
          } else {
            state.score += 100
            if (rng() < 0.32) spawnPickup(state, enemy.x, enemy.y, rng)
          }
        }
      }
    } else {
      if (overlap(bullet, state.base)) {
        bullet.dead = true
        state.base.hp -= 1
        if (state.base.hp <= 0) endGame(state, 'base')
      } else if (overlap(bullet, state.player)) {
        bullet.dead = true
        hurtPlayer(state)
      }
    }
  }
  state.bullets = state.bullets.filter((bullet) => !bullet.dead)
}

function endGame(state, cause) {
  state.status = 'over'
  state.cause = cause
}

/**
 * Advance the tank battle by dt seconds.
 * input: { up, down, left, right, shoot }
 */
export function stepTankGame(state, input = {}, dt = 1 / 60, rng = Math.random) {
  if (state.status !== 'running') return state
  state.dt = Math.min(0.05, Math.max(0.001, dt))
  const current = input || {}
  let dx = (current.right ? 1 : 0) - (current.left ? 1 : 0)
  let dy = (current.down ? 1 : 0) - (current.up ? 1 : 0)
  if (dx && dy) {
    dx *= 0.71
    dy *= 0.71
  }
  if (dx || dy) movePlayer(state, dx * PLAYER_SPEED * state.dt, dy * PLAYER_SPEED * state.dt)
  state.player.cooldown = Math.max(0, state.player.cooldown - state.dt)
  state.player.invulnerable = Math.max(0, state.player.invulnerable - state.dt)
  state.player.rapid = Math.max(0, state.player.rapid - state.dt)
  state.player.shield = Math.max(0, state.player.shield - state.dt)
  if (current.shoot) tankShoot(state)

  for (const enemy of state.enemies) {
    enemyStep(state, enemy, state.dt, rng)
    if (overlap(enemy, state.player)) hurtPlayer(state)
  }
  applyBullets(state, rng)
  updatePickups(state, state.dt)

  state.spawnTimer -= state.dt
  if (state.spawnTimer <= 0 && state.enemiesToSpawn > 0 && state.enemies.length < 4 + state.level) {
    spawnEnemy(state)
    state.spawnTimer = Math.max(0.8, 2.4 - state.level * 0.25)
  }

  if (state.enemiesToSpawn <= 0 && !state.enemies.length && state.status === 'running') {
    if (state.level >= MAX_LEVEL) {
      state.status = 'won'
    } else {
      const next = createTankGame({ level: state.level + 1 })
      next.score = state.score
      next.kills = state.kills
      next.status = 'running'
      next.notice = `第 ${next.level} 关`
      Object.assign(state, next)
    }
  }
  return state
}

export function startTankGame(state) {
  if (state.status === 'ready' || state.status === 'over' || state.status === 'won') {
    state.status = 'running'
  }
  return state
}
