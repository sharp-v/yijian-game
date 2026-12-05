export const RUN_WIDTH = 720
export const RUN_HEIGHT = 360
export const RUN_GROUND = 320

const GRAVITY = 900
const JUMP_SPEED = 340
const RUN_SPEED = 185
const PLAYER_COOLDOWN = 0.22
const ENEMY_COOLDOWN = 1.5
const MAX_LEVEL = 3

let nextId = 1

function id() {
  nextId += 1
  return nextId
}

function box(x, y, w, h) {
  return { x, y, w, h }
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

const PLATFORMS = [
  { x: 120, y: 250, w: 110, h: 14 },
  { x: 300, y: 210, w: 120, h: 14 },
  { x: 490, y: 250, w: 110, h: 14 },
  { x: 220, y: 160, w: 100, h: 14 },
  { x: 420, y: 130, w: 90, h: 14 },
]

export function createRunGun({ level = 1 } = {}) {
  const state = {
    level,
    score: 0,
    kills: 0,
    status: 'ready',
    cause: null,
    notice: '',
    platforms: PLATFORMS.map((platform) => ({ ...platform })),
    player: {
      ...box(120, RUN_GROUND - 30, 18, 30),
      vx: 0,
      vy: 0,
      dir: 1,
      onGround: true,
      cooldown: 0,
      lives: 3,
      invulnerable: 0,
      rapid: 0,
    },
    enemies: [],
    bullets: [],
    pickups: [],
    spawnTimer: 0.7,
    enemiesToSpawn: 3 + level * 2,
  }
  if (level >= 3) state.enemies.push(makeBoss())
  return state
}

function makeBoss() {
  return {
    ...box(RUN_WIDTH - 96, RUN_GROUND - 50, 42, 50),
    vy: 0,
    onGround: true,
    dir: -1,
    cooldown: 1.1,
    hp: 16,
    maxHp: 16,
    speed: 18,
    boss: true,
    id: id(),
  }
}

function spawnEnemy(state) {
  if (state.enemiesToSpawn <= 0) return
  const fromLeft = Math.random() < 0.3
  const x = fromLeft ? 20 : RUN_WIDTH - 44
  const roll = Math.random()
  let type = 'grunt'
  if (state.level >= 2 && roll < 0.28) type = 'heavy'
  else if (state.level >= 2 && roll < 0.46) type = 'scout'
  const config = type === 'heavy'
    ? { w: 26, h: 32, hp: 3, speed: 30, score: 240, color: '#b46a5a' }
    : type === 'scout'
      ? { w: 16, h: 24, hp: 1, speed: 68, score: 150, color: '#e8b078' }
      : { w: 20, h: 28, hp: 1, speed: 42, score: 100, color: '#e08f78' }
  state.enemies.push({
    ...box(x, RUN_GROUND - config.h, config.w, config.h),
    vy: 0,
    onGround: true,
    dir: fromLeft ? 1 : -1,
    cooldown: 0.8 + Math.random() * 0.8,
    hp: config.hp,
    maxHp: config.hp,
    speed: config.speed,
    score: config.score,
    color: config.color,
    type,
    id: id(),
  })
  state.enemiesToSpawn -= 1
}

function moveWithPlatforms(state, entity, dx, dy) {
  const next = { ...entity, x: entity.x + dx, y: entity.y + dy }
  next.x = Math.max(0, Math.min(RUN_WIDTH - next.w, next.x))
  if (dy > 0) {
    const landing = state.platforms.find((platform) =>
      overlap(next, platform) && entity.y + entity.h <= platform.y + 2,
    )
    if (landing) {
      next.y = landing.y - next.h
      next.vy = 0
      next.onGround = true
    }
    if (next.y + next.h >= RUN_GROUND) {
      next.y = RUN_GROUND - next.h
      next.vy = 0
      next.onGround = true
    }
  }
  if (dy < 0) next.onGround = false
  Object.assign(entity, next)
}

function spawnBullet(state, owner, entity, dirX, dirY) {
  const speed = owner === 'player' ? 430 : 220
  state.bullets.push({
    id: id(),
    owner,
    x: entity.x + entity.w / 2 - 2,
    y: entity.y + (owner === 'player' ? 10 : 8),
    w: 5,
    h: 5,
    vx: dirX * speed,
    vy: dirY * speed,
  })
}

function spawnAimedBullet(state, owner, entity, dx, dy) {
  const speed = owner === 'player' ? 430 : 210
  const length = Math.hypot(dx, dy) || 1
  state.bullets.push({
    id: id(),
    owner,
    x: entity.x + entity.w / 2 - 2,
    y: entity.y + 10,
    w: 5,
    h: 5,
    vx: (dx / length) * speed,
    vy: (dy / length) * speed,
  })
}

function shoot(state) {
  if (state.player.cooldown > 0 || state.status !== 'running') return
  const aimUp = state.player.aimUp
  spawnBullet(state, 'player', state.player, aimUp ? 0 : state.player.dir, aimUp ? -1 : 0)
  state.player.cooldown = state.player.rapid > 0 ? 0.1 : PLAYER_COOLDOWN
}

function spawnPickup(state, enemy, rng) {
  const type = enemy.boss ? 'life' : rng() < 0.5 ? 'life' : 'rapid'
  state.pickups.push({
    ...box(enemy.x + enemy.w / 2 - 8, enemy.y + enemy.h / 2 - 8, 16, 16),
    type,
    ttl: 10,
    id: id(),
  })
}

function updatePickups(state, dt) {
  for (const pickup of state.pickups) {
    pickup.ttl -= dt
    if (pickup.ttl <= 0) pickup.dead = true
    else if (overlap(pickup, state.player)) {
      if (pickup.type === 'life') state.player.lives = Math.min(5, state.player.lives + 1)
      else state.player.rapid = 6
      state.score += 25
      pickup.dead = true
    }
  }
  state.pickups = state.pickups.filter((pickup) => !pickup.dead)
}

function hurtPlayer(state) {
  if (state.player.invulnerable > 0) return
  state.player.lives -= 1
  state.player.invulnerable = 2
  state.player.x = 120
  state.player.y = RUN_GROUND - state.player.h
  state.player.vy = 0
  if (state.player.lives <= 0) {
    state.status = 'over'
    state.cause = 'player'
  }
}

function applyBullets(state) {
  for (const bullet of state.bullets) {
    if (bullet.dead) continue
    bullet.x += bullet.vx * state.dt
    bullet.y += bullet.vy * state.dt
    if (bullet.x < -20 || bullet.x > RUN_WIDTH + 20 || bullet.y < -20 || bullet.y > RUN_HEIGHT) {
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
          state.score += enemy.boss ? 900 : enemy.score ?? 100
          if (enemy.boss || (enemy.type === 'heavy' && Math.random() < 0.45)) {
            spawnPickup(state, enemy, Math.random)
          }
        }
      }
    } else if (overlap(bullet, state.player)) {
      bullet.dead = true
      hurtPlayer(state)
    }
  }
  state.bullets = state.bullets.filter((bullet) => !bullet.dead)
}

export function stepRunGun(state, input = {}, dt = 1 / 60, rng = Math.random) {
  if (state.status !== 'running') return state
  state.dt = Math.min(0.05, Math.max(0.001, dt))
  const player = state.player
  const move = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  player.aimUp = Boolean(input.up)
  if (move) {
    player.dir = move
    moveWithPlatforms(state, player, move * RUN_SPEED * state.dt, 0)
  }
  if (input.jump && player.onGround) {
    player.vy = -JUMP_SPEED
    player.onGround = false
  }
  player.vy += GRAVITY * state.dt
  moveWithPlatforms(state, player, 0, player.vy * state.dt)
  player.cooldown = Math.max(0, player.cooldown - state.dt)
  player.invulnerable = Math.max(0, player.invulnerable - state.dt)
  player.rapid = Math.max(0, player.rapid - state.dt)
  if (input.shoot) shoot(state)

  for (const enemy of state.enemies) {
    enemy.vy += GRAVITY * state.dt
    moveWithPlatforms(state, enemy, 0, enemy.vy * state.dt)
    const dx = player.x - enemy.x
    if (Math.abs(dx) > (enemy.boss ? 150 : 60)) {
      enemy.dir = Math.sign(dx) || enemy.dir
      moveWithPlatforms(state, enemy, enemy.dir * (enemy.speed ?? 42) * state.dt, 0)
    }
    enemy.cooldown -= state.dt
    if (enemy.cooldown <= 0 && Math.abs(dx) < 620) {
      if (enemy.boss) {
        spawnAimedBullet(state, 'enemy', enemy, -0.45, 1)
        spawnAimedBullet(state, 'enemy', enemy, 0, 1)
        spawnAimedBullet(state, 'enemy', enemy, 0.45, 1)
        enemy.cooldown = 1.6
      } else {
        spawnBullet(state, 'enemy', enemy, enemy.dir, 0)
        enemy.cooldown = ENEMY_COOLDOWN + rng() * 0.8
      }
    }
    if (overlap(enemy, player)) hurtPlayer(state)
  }
  applyBullets(state)
  updatePickups(state, state.dt)

  state.spawnTimer -= state.dt
  if (state.spawnTimer <= 0 && state.enemiesToSpawn > 0 && state.enemies.length < 4 + state.level) {
    spawnEnemy(state)
    state.spawnTimer = Math.max(0.8, 2.1 - state.level * 0.2)
  }

  if (state.enemiesToSpawn <= 0 && !state.enemies.length && state.status === 'running') {
    if (state.level >= MAX_LEVEL) {
      state.status = 'won'
    } else {
      const next = createRunGun({ level: state.level + 1 })
      next.score = state.score
      next.kills = state.kills
      next.status = 'running'
      next.notice = `第 ${next.level} 关`
      Object.assign(state, next)
    }
  }
  return state
}

export function startRunGun(state) {
  if (state.status === 'ready' || state.status === 'over' || state.status === 'won') {
    state.status = 'running'
  }
  return state
}
