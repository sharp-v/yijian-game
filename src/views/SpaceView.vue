<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import { recordPlay } from '../lib/stats'
import { sfx } from '../lib/audio'
import { useAutoPause } from '../lib/auto-pause'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.space.best.v1'
const WIDTH = 720
const HEIGHT = 520
const canvas = ref(null)
const score = ref(0)
const best = ref(0)
const lives = ref(3)
const level = ref(1)
const state = ref('ready')
const paused = ref(false)

let ctx = null
let raf = 0
let lastTime = 0
let game = null
let direction = 0
let pointerX = WIDTH / 2
let spawnTimer = 0
let shootTimer = 0

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function saveBest() {
  try {
    const stored = readBest()
    if (score.value > stored) {
      best.value = score.value
      localStorage.setItem(BEST_KEY, String(best.value))
    } else {
      best.value = stored
    }
  } catch {
    /* noop */
  }
}

function setupCanvas() {
  const target = canvas.value
  if (!target) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  target.width = WIDTH * dpr
  target.height = HEIGHT * dpr
  target.style.width = `${WIDTH}px`
  target.style.height = `${HEIGHT}px`
  ctx = target.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function makeStars() {
  return Array.from({ length: 70 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    speed: 12 + Math.random() * 34,
    size: Math.random() < 0.8 ? 1 : 2,
  }))
}

function reset() {
  game = {
    player: { x: WIDTH / 2, y: HEIGHT - 56, w: 34, h: 28, speed: 450 },
    bullets: [],
    enemies: [],
    particles: [],
    stars: makeStars(),
  }
  score.value = 0
  lives.value = 3
  level.value = 1
  state.value = 'ready'
  paused.value = false
  direction = 0
  pointerX = WIDTH / 2
  spawnTimer = 0
  shootTimer = 0
  recordPlay('space')
  draw()
}

function start() {
  reset()
  state.value = 'playing'
  sfx('deal')
}

function togglePause() {
  if (state.value === 'ready' || state.value === 'over') return
  paused.value = !paused.value
}

useAutoPause(
  () => state.value === 'playing' && !paused.value,
  () => { paused.value = true },
)

function launch() {
  if (state.value === 'over') start()
  else if (state.value === 'ready') {
    state.value = 'playing'
    sfx('tick')
  } else if (paused.value) {
    paused.value = false
  }
}

function spawnEnemy() {
  const hp = Math.random() < 0.18 ? 2 : 1
  const size = hp > 1 ? 30 : 24
  game.enemies.push({
    x: 28 + Math.random() * (WIDTH - 56 - size),
    y: -size,
    size,
    hp,
    vy: 52 + Math.min(level.value * 8, 100) + Math.random() * 22,
    phase: Math.random() * Math.PI * 2,
  })
}

function explode(x, y, color, amount = 10) {
  for (let i = 0; i < amount; i += 1) {
    const angle = Math.random() * Math.PI * 2
    const speed = 35 + Math.random() * 120
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      color,
      size: 1 + Math.random() * 2,
    })
  }
}

function hitEnemy(enemy) {
  enemy.hp -= 1
  if (enemy.hp <= 0) {
    explode(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, '#e2b96f', 12)
    game.enemies.splice(game.enemies.indexOf(enemy), 1)
    score.value += 20 + level.value * 4
    if (score.value > best.value) best.value = score.value
    level.value = 1 + Math.floor(score.value / 500)
    sfx('capture')
  } else {
    explode(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, '#8fb8d8', 5)
  }
}

function loseLife() {
  lives.value -= 1
  explode(game.player.x, game.player.y, '#e58c78', 28)
  sfx('lose')
  if (lives.value <= 0) {
    state.value = 'over'
    saveBest()
    return
  }
  game.enemies = []
  game.bullets = []
  game.player.x = WIDTH / 2
  pointerX = WIDTH / 2
  state.value = 'ready'
}

function update(dt) {
  if (!game || state.value !== 'playing' || paused.value) return
  const player = game.player
  if (direction) {
    player.x += direction * player.speed * dt
    pointerX = player.x
  } else {
    player.x += (pointerX - player.x) * Math.min(1, dt * 7)
  }
  player.x = Math.max(22, Math.min(WIDTH - 22, player.x))

  for (const star of game.stars) {
    star.y += star.speed * dt
    if (star.y > HEIGHT) {
      star.y = -2
      star.x = Math.random() * WIDTH
    }
  }

  shootTimer += dt * 1000
  if (shootTimer >= Math.max(110, 260 - level.value * 10)) {
    shootTimer = 0
    game.bullets.push({ x: player.x, y: player.y - 18, vy: -540 })
    sfx('click')
  }

  for (const bullet of game.bullets) bullet.y += bullet.vy * dt
  game.bullets = game.bullets.filter((bullet) => bullet.y > -20)

  spawnTimer += dt * 1000
  const spawnEvery = Math.max(280, 800 - level.value * 45)
  if (spawnTimer >= spawnEvery) {
    spawnTimer = 0
    spawnEnemy()
  }

  for (const enemy of game.enemies) {
    enemy.y += enemy.vy * dt
    enemy.x += Math.sin(enemy.phase + enemy.y * 0.012) * 22 * dt
  }

  for (let i = game.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = game.bullets[i]
    for (const enemy of game.enemies) {
      if (
        bullet.x > enemy.x
        && bullet.x < enemy.x + enemy.size
        && bullet.y > enemy.y
        && bullet.y < enemy.y + enemy.size
      ) {
        game.bullets.splice(i, 1)
        hitEnemy(enemy)
        break
      }
    }
  }

  for (const enemy of game.enemies) {
    if (
      Math.abs(enemy.x + enemy.size / 2 - player.x) < (enemy.size + player.w) / 2 - 2
      && enemy.y + enemy.size > player.y - player.h / 2
      && enemy.y < player.y + player.h / 2
    ) {
      loseLife()
      return
    }
    if (enemy.y > HEIGHT - 18) {
      loseLife()
      return
    }
  }

  for (const particle of game.particles) {
    particle.x += particle.vx * dt
    particle.y += particle.vy * dt
    particle.life -= dt
  }
  game.particles = game.particles.filter((particle) => particle.life > 0)
}

function draw() {
  if (!ctx || !game) return
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  bg.addColorStop(0, '#081018')
  bg.addColorStop(1, '#050a0e')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  for (const star of game.stars) {
    ctx.fillStyle = `rgba(214, 232, 238, ${0.25 + star.speed / 90})`
    ctx.fillRect(star.x, star.y, star.size, star.size)
  }

  for (const bullet of game.bullets) {
    ctx.fillStyle = '#c8f0dd'
    ctx.shadowColor = 'rgba(142, 235, 196, 0.7)'
    ctx.shadowBlur = 8
    ctx.fillRect(bullet.x - 1.5, bullet.y - 8, 3, 10)
    ctx.shadowBlur = 0
  }

  for (const enemy of game.enemies) {
    ctx.fillStyle = enemy.hp > 1 ? '#8fb8d8' : '#e2b96f'
    ctx.globalAlpha = 0.9
    ctx.beginPath()
    ctx.moveTo(enemy.x + enemy.size / 2, enemy.y)
    ctx.lineTo(enemy.x + enemy.size, enemy.y + enemy.size * 0.7)
    ctx.lineTo(enemy.x + enemy.size * 0.7, enemy.y + enemy.size)
    ctx.lineTo(enemy.x + enemy.size * 0.3, enemy.y + enemy.size)
    ctx.lineTo(enemy.x, enemy.y + enemy.size * 0.7)
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(7, 14, 18, 0.45)'
    ctx.fillRect(enemy.x + enemy.size * 0.34, enemy.y + enemy.size * 0.34, enemy.size * 0.32, 4)
  }

  const player = game.player
  ctx.save()
  ctx.translate(player.x, player.y)
  ctx.fillStyle = '#d8ead9'
  ctx.beginPath()
  ctx.moveTo(0, -player.h / 2)
  ctx.lineTo(player.w / 2, player.h / 2)
  ctx.lineTo(player.w * 0.24, player.h * 0.28)
  ctx.lineTo(0, player.h / 2)
  ctx.lineTo(-player.w * 0.24, player.h * 0.28)
  ctx.lineTo(-player.w / 2, player.h / 2)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(127, 214, 173, 0.8)'
  ctx.fillRect(-3, player.h * 0.22, 6, 6)
  ctx.restore()

  for (const particle of game.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife)
    ctx.fillStyle = particle.color
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size)
  }
  ctx.globalAlpha = 1
}

function tick(time) {
  if (!lastTime) lastTime = time
  const dt = Math.min((time - lastTime) / 1000, 0.033)
  lastTime = time
  update(dt)
  draw()
  raf = requestAnimationFrame(tick)
}

function onKey(event) {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
    direction = -1
    pointerX = game?.player.x ?? pointerX
    event.preventDefault()
  } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
    direction = 1
    pointerX = game?.player.x ?? pointerX
    event.preventDefault()
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    launch()
  } else if (event.key === 'p' || event.key === 'P') {
    event.preventDefault()
    togglePause()
  }
}

function onKeyUp(event) {
  if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(event.key)) direction = 0
}

function onPointerMove(event) {
  if (!canvas.value) return
  const rect = canvas.value.getBoundingClientRect()
  pointerX = ((event.clientX - rect.left) / rect.width) * WIDTH
}

onMounted(() => {
  best.value = readBest()
  setupCanvas()
  reset()
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKeyUp)
  raf = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keyup', onKeyUp)
  saveBest()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="togglePause">{{ paused ? '继续' : '暂停' }}</button>
      <button class="btn btn-sm" type="button" @click="start">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main space-main">
        <div class="space-stage">
          <canvas
            ref="canvas"
            class="space-canvas"
            @pointermove="onPointerMove"
            @pointerdown="launch"
          ></canvas>

          <div v-if="state === 'ready'" class="space-overlay transparent" @pointerdown="launch">
            <span class="eyebrow">SPACE RUN</span>
            <strong>穿过星群，别被击中</strong>
            <p>移动飞船自动射击 · 鼠标 / ← → 移动 · P 暂停</p>
            <button class="btn btn-primary" type="button" @click.stop="launch">开始</button>
          </div>
          <div v-else-if="state === 'over'" class="space-overlay">
            <span class="eyebrow">GAME OVER</span>
            <strong>飞船坠毁</strong>
            <p>得分 {{ score.toLocaleString() }} · 最高 {{ best.toLocaleString() }}</p>
            <button class="btn btn-primary" type="button" @click="start">再来一次</button>
          </div>
          <div v-else-if="paused" class="space-overlay">
            <span class="eyebrow">PAUSED</span>
            <strong>已暂停</strong>
            <button class="btn btn-primary" type="button" @click="paused = false">继续</button>
          </div>
        </div>

        <div class="space-foot">
          <div class="space-hints">
            <span><kbd>←</kbd><kbd>→</kbd> 移动</span>
            <span>鼠标移动</span>
            <span>自动射击</span>
            <span><kbd>P</kbd> 暂停</span>
          </div>
          <div class="space-lives">
            <span v-for="n in lives" :key="n" class="ship-life"></span>
            <em>{{ lives }} 艘</em>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>太空射击</span><span>SPACE RUN</span></div>
          <div class="side-row"><span class="label">当前得分</span><span class="value">{{ score.toLocaleString() }}</span></div>
          <div class="side-row"><span class="label">最高分</span><span class="value">{{ best.toLocaleString() }}</span></div>
          <div class="side-row"><span class="label">等级</span><span class="value">{{ level }}</span></div>
          <div class="side-row"><span class="label">剩余飞船</span><span class="value">{{ lives }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>飞船会自动开火。移动飞船躲开敌机，别让敌机撞到你或飞出屏幕底部。</p>
          <p>每得 500 分升一级，敌机速度与刷新频率都会提高。</p>
        </div>
      </aside>
    </div>
  </GameShell>
</template>

<style scoped>
.space-main {
  padding: 16px;
}

.space-stage {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(143, 184, 216, 0.2);
  border-radius: 18px;
  background: #050a0e;
  box-shadow: var(--shadow-lg);
}

.space-canvas {
  display: block;
  width: 100%;
  max-width: 720px;
  height: auto;
  margin: 0 auto;
  touch-action: none;
}

.space-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  background: rgba(4, 9, 13, 0.78);
  color: var(--text);
  text-align: center;
  backdrop-filter: blur(3px);
}

.space-overlay.transparent {
  background: rgba(4, 9, 13, 0.36);
}

.space-overlay .eyebrow {
  color: #8fb8d8;
  font-size: calc((8px) * var(--text-scale, 1));
}

.space-overlay strong {
  font-family: var(--font-display);
  font-size: calc((28px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.05em;
}

.space-overlay p {
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.space-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 4px 0;
}

.space-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.space-hints span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

kbd {
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border: 1px solid rgba(220, 238, 224, 0.14);
  border-radius: 3px;
  background: rgba(8, 20, 14, 0.32);
  color: rgba(222, 239, 225, 0.6);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.space-lives {
  display: flex;
  align-items: center;
  gap: 4px;
}

.space-lives em {
  margin-left: 4px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.ship-life {
  width: 0;
  height: 0;
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
  border-bottom: 8px solid #8fd6c2;
}

.tip-card p {
  margin-bottom: 9px;
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.7;
}

.tip-card p:last-child {
  margin-bottom: 0;
}

@media (max-width: 680px) {
  .space-main {
    padding: 8px;
  }

  .space-foot {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
