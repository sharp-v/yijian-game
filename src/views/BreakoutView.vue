<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import {
  BREAKOUT_HEIGHT,
  BREAKOUT_WIDTH,
  aliveBricks,
  createGame,
  launchBall,
  nextLevel,
  stepGame,
} from '../games/breakout'
import { recordPlay } from '../lib/stats'
import { sfx } from '../lib/audio'
import { useAutoPause } from '../lib/auto-pause'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.breakout.best.v1'
const canvas = ref(null)
const score = ref(0)
const lives = ref(3)
const level = ref(1)
const state = ref('ready')
const best = ref(0)
const paused = ref(false)

let game = null
let ctx = null
let raf = 0
let lastTime = 0
let direction = 0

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
  target.width = BREAKOUT_WIDTH * dpr
  target.height = BREAKOUT_HEIGHT * dpr
  target.style.width = `${BREAKOUT_WIDTH}px`
  target.style.height = `${BREAKOUT_HEIGHT}px`
  ctx = target.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function sync() {
  if (!game) return
  score.value = game.score
  lives.value = game.lives
  level.value = game.level
  state.value = game.state
  if (game.score > best.value) best.value = game.score
}

function reset(levelValue = 1) {
  game = createGame(levelValue)
  paused.value = false
  sync()
  recordPlay('breakout')
  draw()
}

function restart() {
  reset(1)
}

function launch() {
  if (!game) return
  if (game.state === 'ready') {
    launchBall(game)
    sfx('tick')
    sync()
  } else if (game.state === 'won') {
    game = nextLevel(game)
    launchBall(game)
    sync()
    sfx('win')
  } else if (game.state === 'over') {
    restart()
  }
}

function drawRoundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

function draw() {
  if (!ctx || !game) return
  ctx.clearRect(0, 0, BREAKOUT_WIDTH, BREAKOUT_HEIGHT)
  const bg = ctx.createLinearGradient(0, 0, 0, BREAKOUT_HEIGHT)
  bg.addColorStop(0, '#0c1a13')
  bg.addColorStop(1, '#07100b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, BREAKOUT_WIDTH, BREAKOUT_HEIGHT)

  ctx.strokeStyle = 'rgba(170, 207, 181, 0.06)'
  ctx.lineWidth = 1
  for (let x = 40; x < BREAKOUT_WIDTH; x += 80) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, BREAKOUT_HEIGHT)
    ctx.stroke()
  }
  for (let y = 0; y < BREAKOUT_HEIGHT; y += 80) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(BREAKOUT_WIDTH, y)
    ctx.stroke()
  }

  for (const brick of game.bricks) {
    if (!brick.alive) continue
    ctx.globalAlpha = brick.hp > 1 ? 1 : 0.82
    ctx.fillStyle = brick.color
    drawRoundRect(ctx, brick.x, brick.y, brick.w, brick.h, 4)
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'
    ctx.fillRect(brick.x + 4, brick.y + 3, brick.w - 8, 2)
    if (brick.hp > 1) {
      ctx.fillStyle = 'rgba(7, 18, 12, 0.55)'
      ctx.beginPath()
      ctx.arc(brick.x + brick.w - 8, brick.y + 7, 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  const paddle = game.paddle
  const paddleGradient = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x, paddle.y + paddle.h)
  paddleGradient.addColorStop(0, '#d8ead9')
  paddleGradient.addColorStop(1, '#a8cbb2')
  ctx.fillStyle = paddleGradient
  drawRoundRect(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 6)
  ctx.fill()

  const ball = game.ball
  ctx.beginPath()
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2)
  ctx.fillStyle = '#f1e7d4'
  ctx.shadowColor = 'rgba(241, 231, 212, 0.5)'
  ctx.shadowBlur = 14
  ctx.fill()
  ctx.shadowBlur = 0

  ctx.fillStyle = 'rgba(208, 230, 212, 0.26)'
  ctx.font = '9px "DM Mono", monospace'
  ctx.textAlign = 'left'
  ctx.fillText(`LEVEL ${game.level}`, 40, 28)
  ctx.textAlign = 'right'
  ctx.fillText(`${aliveBricks(game)} BRICKS`, BREAKOUT_WIDTH - 40, 28)
}

function tick(time) {
  if (!lastTime) lastTime = time
  const dt = (time - lastTime) / 1000
  lastTime = time
  if (game && !paused.value) {
    const before = game.score
    stepGame(game, dt, direction)
    if (game.score !== before) {
      sfx('tick')
    }
    if (game.state === 'over' && state.value !== 'over') {
      saveBest()
      sfx('lose')
    }
    if (game.state === 'won' && state.value !== 'won') {
      sfx('win')
    }
    sync()
  }
  draw()
  raf = requestAnimationFrame(tick)
}

function onKey(event) {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
    direction = -1
    event.preventDefault()
  } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
    direction = 1
    event.preventDefault()
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    if (game?.state === 'ready' || game?.state === 'won' || game?.state === 'over') launch()
    else paused.value = !paused.value
  } else if (event.key === 'p' || event.key === 'P') {
    event.preventDefault()
    paused.value = !paused.value
  }
}

function onKeyUp(event) {
  if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(event.key)) direction = 0
}

function onPointerMove(event) {
  if (!game || !canvas.value) return
  const rect = canvas.value.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * BREAKOUT_WIDTH
  game.paddle.x = Math.max(20, Math.min(BREAKOUT_WIDTH - 20 - game.paddle.w, x - game.paddle.w / 2))
}

function onPointerDown() {
  launch()
}

useAutoPause(
  () => Boolean(game) && !paused.value,
  () => { paused.value = true },
)

onMounted(() => {
  best.value = readBest()
  setupCanvas()
  reset(1)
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
      <button class="btn btn-sm" type="button" @click="paused = !paused">{{ paused ? '继续' : '暂停' }}</button>
      <button class="btn btn-sm" type="button" @click="restart">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main breakout-main">
        <div class="breakout-stage">
          <canvas
            ref="canvas"
            class="breakout-canvas"
            @pointermove="onPointerMove"
            @pointerdown="onPointerDown"
          ></canvas>

          <div v-if="state === 'ready'" class="breakout-overlay transparent" @pointerdown="launch">
            <span class="eyebrow">BREAKOUT</span>
            <strong>移动挡板，清空砖块</strong>
            <p>点击画面或按空格发球 · 鼠标 / ← → 移动挡板</p>
            <button class="btn btn-primary" type="button" @click.stop="launch">发球</button>
          </div>

          <div v-else-if="state === 'won'" class="breakout-overlay">
            <span class="eyebrow">LEVEL CLEAR</span>
            <strong>第 {{ level }} 关通过</strong>
            <p>当前得分 {{ score.toLocaleString() }}</p>
            <button class="btn btn-primary" type="button" @click="launch">进入下一关</button>
          </div>

          <div v-else-if="state === 'over'" class="breakout-overlay">
            <span class="eyebrow">GAME OVER</span>
            <strong>球掉光了</strong>
            <p>本局得分 {{ score.toLocaleString() }} · 最高 {{ best.toLocaleString() }}</p>
            <button class="btn btn-primary" type="button" @click="restart">再来一局</button>
          </div>

          <div v-else-if="paused" class="breakout-overlay">
            <span class="eyebrow">PAUSED</span>
            <strong>已暂停</strong>
            <button class="btn btn-primary" type="button" @click="paused = false">继续</button>
          </div>
        </div>

        <div class="breakout-foot">
          <div class="breakout-hints">
            <span><kbd>←</kbd><kbd>→</kbd> 移动</span>
            <span><kbd>Space</kbd> 发球 / 暂停</span>
            <span>鼠标移动挡板</span>
          </div>
          <div class="breakout-lives">
            <span v-for="n in lives" :key="n" class="life"></span>
            <em>{{ lives }} 条命</em>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>打砖块</span><span>BREAKOUT</span></div>
          <div class="side-row"><span class="label">当前得分</span><span class="value">{{ score.toLocaleString() }}</span></div>
          <div class="side-row"><span class="label">最高分</span><span class="value">{{ best.toLocaleString() }}</span></div>
          <div class="side-row"><span class="label">关卡</span><span class="value">{{ level }}</span></div>
          <div class="side-row"><span class="label">剩余砖块</span><span class="value">{{ game ? aliveBricks(game) : 0 }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>用挡板接住小球，打掉所有砖块进入下一关。每关砖块更硬。</p>
          <p>球撞到挡板边缘会改变角度，试着用边缘控制反弹方向。</p>
        </div>
      </aside>
    </div>
  </GameShell>
</template>

<style scoped>
.breakout-main {
  padding: 16px;
}

.breakout-stage {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: #08130e;
  box-shadow: var(--shadow-lg);
}

.breakout-canvas {
  display: block;
  width: 100%;
  max-width: 720px;
  height: auto;
  margin: 0 auto;
  touch-action: none;
}

.breakout-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  background: rgba(5, 13, 9, 0.78);
  color: var(--text);
  text-align: center;
  backdrop-filter: blur(3px);
}

.breakout-overlay.transparent {
  background: rgba(5, 13, 9, 0.38);
}

.breakout-overlay .eyebrow {
  color: #e2c583;
  font-size: calc((8px) * var(--text-scale, 1));
}

.breakout-overlay strong {
  font-family: var(--font-display);
  font-size: calc((28px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.05em;
}

.breakout-overlay p {
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.breakout-overlay .btn {
  margin-top: 5px;
}

.breakout-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 4px 0;
}

.breakout-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.breakout-hints span {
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

.breakout-lives {
  display: flex;
  align-items: center;
  gap: 4px;
}

.breakout-lives em {
  margin-left: 4px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.life {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e58c78;
  box-shadow: 0 0 6px rgba(229, 140, 120, 0.35);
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
  .breakout-main {
    padding: 8px;
  }

  .breakout-foot {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
