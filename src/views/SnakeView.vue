<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  SNAKE_GRID,
  createSnakeState,
  queueSnakeDirection,
  snakeSpeed,
  stepSnake,
} from '../games/snake'
import { recordPlay, recordResult, updateBest } from '../lib/stats'
import { sfx } from '../lib/audio'
import { useAutoPause } from '../lib/auto-pause'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const GRID = SNAKE_GRID
const BEST_KEY = 'yijian.snake.best.v1'
const MODE_KEY = 'yijian.snake.modes.v1'
const canvasRef = ref(null)
const stageRef = ref(null)

function readModes() {
  try {
    const saved = JSON.parse(localStorage.getItem(MODE_KEY) || '{}')
    return { wrap: saved.wrap !== false, obstacles: saved.obstacles !== false }
  } catch {
    return { wrap: true, obstacles: true }
  }
}

const modes = readModes()
const wrapMode = ref(modes.wrap)
const obstaclesMode = ref(modes.obstacles)
const gameState = ref(createSnakeState({ wrap: wrapMode.value, obstacles: obstaclesMode.value }))
const best = ref(Number(localStorage.getItem(BEST_KEY) || 0))
const result = ref({ show: false })
const resultRecorded = ref(false)

let boardPx = 520
let ctx = null
let timer = null
let disposed = false
let resizeObserver = null

const snake = computed(() => gameState.value.snake)
const food = computed(() => gameState.value.food)
const special = computed(() => gameState.value.special)
const obstacles = computed(() => gameState.value.obstacles)
const direction = computed(() => gameState.value.direction)
const score = computed(() => gameState.value.score)
const foods = computed(() => gameState.value.foods)
const boost = computed(() => gameState.value.boost)
const status = computed(() => gameState.value.status)
const speed = computed(() => snakeSpeed(gameState.value))
const statusText = computed(() => {
  if (status.value === 'running') return boost.value > 0 ? '加速中' : '游动中'
  if (status.value === 'paused') return '已暂停'
  if (status.value === 'over') return '本局结束'
  return '等待开始'
})
const resultLines = computed(() => [
  { label: '本局得分', value: String(score.value) },
  { label: '最高分', value: String(best.value) },
  { label: '蛇身长度', value: String(snake.value.length) },
  { label: '避开障碍', value: String(obstacles.value.length) },
])

function saveModes() {
  try {
    localStorage.setItem(MODE_KEY, JSON.stringify({ wrap: wrapMode.value, obstacles: obstaclesMode.value }))
  } catch {
    /* noop */
  }
}

const keyDirs = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
}

function resetState() {
  clearTimer()
  gameState.value = createSnakeState({ wrap: wrapMode.value, obstacles: obstaclesMode.value })
  resultRecorded.value = false
  result.value = { show: false }
  draw()
}

function startGame() {
  clearTimer()
  resetState()
  gameState.value = { ...gameState.value, status: 'running' }
  recordPlay('snake')
  sfx('click')
  schedule()
}

function schedule() {
  clearTimer()
  if (status.value !== 'running' || disposed) return
  timer = setTimeout(tick, speed.value)
}

function clearTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}

function tick() {
  if (status.value !== 'running' || disposed) return
  const step = stepSnake(gameState.value)
  gameState.value = step.state
  if (step.event === 'eat' || step.event === 'special') {
    sfx(step.event === 'special' ? 'win' : 'place')
    if (score.value > best.value) {
      best.value = score.value
      localStorage.setItem(BEST_KEY, String(best.value))
      updateBest('snake', best.value)
    }
  }
  if (step.event === 'crash') {
    finishGame()
    return
  }
  draw()
  schedule()
}

function finishGame() {
  clearTimer()
  if (!resultRecorded.value) {
    resultRecorded.value = true
    recordResult('snake', 'loss')
  }
  sfx('lose')
  result.value = { show: true }
  draw()
}

const resultTitle = computed(() => {
  if (gameState.value.cause === 'obstacle') return '撞上障碍物了'
  if (gameState.value.cause === 'self') return '咬到自己了'
  if (gameState.value.cause === 'wall') return '撞到墙了'
  return '本局结束'
})

const resultSubtitle = computed(() => (
  gameState.value.cause === 'obstacle'
    ? '障碍物会随得分刷新。留意红色石块，穿墙也绕不过去。'
    : '差一点就能再长一节。调整方向，再来一次。'
))

function turn(dir) {
  if (status.value === 'over') return
  if (status.value === 'ready') {
    startGame()
    if (dir === 'left') return
  }
  if (status.value === 'paused') return
  gameState.value = queueSnakeDirection(gameState.value, dir)
}

function togglePause() {
  if (status.value === 'running') {
    gameState.value = { ...gameState.value, status: 'paused' }
    clearTimer()
    sfx('tick')  } else if (status.value === 'paused') {
    gameState.value = { ...gameState.value, status: 'running' }
    sfx('tick')
    schedule()
  }
}

useAutoPause(() => status.value === 'running', togglePause)

function toggleWrap() {
  wrapMode.value = !wrapMode.value
  gameState.value = { ...gameState.value, wrap: wrapMode.value }
  saveModes()
  sfx('tick')
  draw()
}

function toggleObstacles() {
  obstaclesMode.value = !obstaclesMode.value
  const next = { ...gameState.value, obstaclesEnabled: obstaclesMode.value }
  if (!obstaclesMode.value) {
    next.obstacles = []
  } else if (!next.obstacles.length) {
    next.nextObstacleAt = next.foods + 1
  }
  gameState.value = next
  saveModes()
  sfx('tick')
  draw()
}

function handleKeydown(event) {
  if (result.value.show) return
  if (document.querySelector('.modal-mask')) return
  const dir = keyDirs[event.key]
  if (dir) {
    event.preventDefault()
    turn(dir)
    return
  }
  if (event.code === 'Space') {
    event.preventDefault()
    togglePause()
  }
}

function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  if (!ctx) ctx = canvas.getContext('2d')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const size = boardPx
  if (canvas.width !== Math.round(size * dpr)) {
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    canvas.style.width = `${size}px`
    canvas.style.height = `${size}px`
  }
  const context = ctx
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  const cell = size / GRID

  const background = context.createLinearGradient(0, 0, size, size)
  background.addColorStop(0, '#0e1c15')
  background.addColorStop(1, '#0a130f')
  context.fillStyle = background
  context.fillRect(0, 0, size, size)

  context.strokeStyle = 'rgba(144, 196, 158, 0.055)'
  context.lineWidth = 1
  for (let i = 1; i < GRID; i += 1) {
    context.beginPath()
    context.moveTo(i * cell, 0)
    context.lineTo(i * cell, size)
    context.stroke()
    context.beginPath()
    context.moveTo(0, i * cell)
    context.lineTo(size, i * cell)
    context.stroke()
  }

  if (gameState.value.wrap) {
    context.fillStyle = 'rgba(143, 214, 148, 0.08)'
    context.fillRect(0, 0, size, 2)
    context.fillRect(0, size - 2, size, 2)
    context.fillRect(0, 0, 2, size)
    context.fillRect(size - 2, 0, 2, size)
  }

  obstacles.value.forEach((cellData) => {
    const x = cellData.x * cell
    const y = cellData.y * cell
    context.fillStyle = '#2b211b'
    roundedRect(context, x + cell * 0.12, y + cell * 0.12, cell * 0.76, cell * 0.76, cell * 0.14)
    context.fill()
    context.strokeStyle = 'rgba(229, 165, 99, 0.5)'
    context.lineWidth = 1
    context.stroke()
    context.strokeStyle = 'rgba(229, 165, 99, 0.22)'
    context.beginPath()
    context.moveTo(x + cell * 0.25, y + cell * 0.3)
    context.lineTo(x + cell * 0.75, y + cell * 0.7)
    context.moveTo(x + cell * 0.3, y + cell * 0.7)
    context.lineTo(x + cell * 0.7, y + cell * 0.3)
    context.stroke()
  })

  if (food.value) {
    const fx = (food.value.x + 0.5) * cell
    const fy = (food.value.y + 0.5) * cell
    context.save()
    context.shadowColor = 'rgba(229, 165, 99, 0.8)'
    context.shadowBlur = cell * 0.9
    context.fillStyle = '#e5a563'
    context.beginPath()
    context.arc(fx, fy, cell * 0.31, 0, Math.PI * 2)
    context.fill()
    context.restore()
    context.fillStyle = '#8fd694'
    context.beginPath()
    context.ellipse(fx + cell * 0.18, fy - cell * 0.28, cell * 0.13, cell * 0.06, -0.6, 0, Math.PI * 2)
    context.fill()
  }

  if (special.value) {
    const sx = (special.value.x + 0.5) * cell
    const sy = (special.value.y + 0.5) * cell
    context.save()
    context.translate(sx, sy)
    context.shadowColor = 'rgba(244, 211, 128, 0.95)'
    context.shadowBlur = cell * 1.1
    context.fillStyle = '#f4d380'
    context.beginPath()
    context.moveTo(0, -cell * 0.36)
    context.lineTo(cell * 0.26, 0)
    context.lineTo(0, cell * 0.36)
    context.lineTo(-cell * 0.26, 0)
    context.closePath()
    context.fill()
    context.restore()
  }

  const length = snake.value.length
  snake.value.forEach((segment, index) => {
    const t = length <= 1 ? 0 : index / (length - 1)
    const x = segment.x * cell
    const y = segment.y * cell
    const inset = cell * (index === 0 ? 0.065 : 0.1)
    const radius = index === 0 ? cell * 0.33 : cell * 0.27
    const color =
      index === 0
        ? '#b7f2ce'
        : `rgb(${Math.round(127 - t * 64)}, ${Math.round(214 - t * 71)}, ${Math.round(173 - t * 66)})`
    context.fillStyle = color
    context.shadowColor = index === 0 ? 'rgba(141, 232, 177, 0.55)' : 'transparent'
    context.shadowBlur = index === 0 ? cell * 0.5 : 0
    roundedRect(context, x + inset, y + inset, cell - inset * 2, cell - inset * 2, radius)
    context.fill()
  })
  context.shadowBlur = 0

  const head = snake.value[0]
  if (head) {
    const hx = (head.x + 0.5) * cell
    const hy = (head.y + 0.5) * cell
    if (boost.value > 0) {
      context.strokeStyle = 'rgba(244, 211, 128, 0.7)'
      context.lineWidth = 2
      context.beginPath()
      context.arc(hx, hy, cell * 0.52, 0, Math.PI * 2)
      context.stroke()
    }
    const eyeOffset = cell * 0.15
    const forward = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[direction.value]
    const side = { up: [1, 0], down: [1, 0], left: [0, 1], right: [0, 1] }[direction.value]
    for (const sign of [-1, 1]) {
      const ex = hx + forward[0] * eyeOffset * 0.6 + side[0] * eyeOffset * sign
      const ey = hy + forward[1] * eyeOffset * 0.6 + side[1] * eyeOffset * sign
      context.fillStyle = '#102019'
      context.beginPath()
      context.arc(ex, ey, cell * 0.075, 0, Math.PI * 2)
      context.fill()
    }
  }
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}

function resize() {
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  if (rect.width < 10) return
  boardPx = Math.floor(Math.min(rect.width, 560))
  draw()
}

onMounted(() => {
  resetState()
  window.addEventListener('keydown', handleKeydown)
  requestAnimationFrame(() => {
    resize()
    resizeObserver = new ResizeObserver(resize)
    if (stageRef.value) resizeObserver.observe(stageRef.value)
  })
})

onBeforeUnmount(() => {
  disposed = true
  clearTimer()
  resizeObserver?.disconnect()
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="startGame">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M14.5 6A6 6 0 1 0 15 10M14.5 3v3.2h-3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        重新开局
      </button>
    </template>

    <div class="play-layout">
      <section class="play-main">
        <div class="snake-topline">
          <div class="turn-info">
            <span class="status-dot" :class="{ thinking: status === 'running' }"></span>
            <strong>{{ statusText }}</strong>
            <span v-if="status === 'running'" class="speed">速度 {{ speed }}ms</span>
          </div>
          <div class="board-meta"><span>得分 {{ score }}</span><span>最高 {{ best }}</span></div>
        </div>

        <div class="snake-modebar">
          <span class="mode-label">玩法</span>
          <button type="button" :class="{ active: wrapMode }" @click="toggleWrap">穿墙 {{ wrapMode ? '开' : '关' }}</button>
          <button type="button" :class="{ active: obstaclesMode }" @click="toggleObstacles">障碍 {{ obstaclesMode ? '开' : '关' }}</button>
          <span v-if="boost > 0" class="boost-tag">⚡ 加速 {{ boost }}</span>
        </div>

        <div ref="stageRef" class="snake-stage">
          <canvas ref="canvasRef" class="snake-canvas" aria-label="贪吃蛇游戏区域"></canvas>

          <div v-if="status === 'ready'" class="snake-overlay">
            <span class="eyebrow">READY</span>
            <h3>准备好了吗</h3>
            <p>方向键或 WASD 控制方向，空格暂停。<br />穿墙、躲避随机石块，吃加速食物冲分。</p>
            <button class="btn btn-primary" type="button" @click="startGame">开始游戏</button>
          </div>
          <button v-else-if="status === 'paused'" class="snake-overlay pause-overlay" type="button" @click="togglePause">
            <span class="pause-glyph">Ⅱ</span>
            <strong>已暂停</strong>
            <span>点击或按空格继续</span>
          </button>
        </div>

        <div class="snake-controls">
          <div class="dpad" aria-label="方向控制">
            <button type="button" class="dpad-btn up" aria-label="向上" @click="turn('up')">↑</button>
            <button type="button" class="dpad-btn left" aria-label="向左" @click="turn('left')">←</button>
            <button type="button" class="dpad-btn center" aria-label="暂停" @click="togglePause">Ⅱ</button>
            <button type="button" class="dpad-btn right" aria-label="向右" @click="turn('right')">→</button>
            <button type="button" class="dpad-btn down" aria-label="向下" @click="turn('down')">↓</button>
          </div>
          <div class="keyboard-hint">
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键</span>
            <span><kbd>Space</kbd> 暂停</span>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>本局</span><span>RUN</span></div>
          <div class="side-row"><span class="label">得分</span><span class="value">{{ score }}</span></div>
          <div class="side-row"><span class="label">最高分</span><span class="value">{{ best }}</span></div>
          <div class="side-row"><span class="label">蛇身长度</span><span class="value">{{ snake.length }}</span></div>
          <div class="side-row"><span class="label">吃掉光点</span><span class="value">{{ foods }}</span></div>
          <div class="side-row"><span class="label">障碍物</span><span class="value">{{ obstacles.length }}</span></div>
          <div class="side-row"><span class="label">加速剩余</span><span class="value">{{ boost }} 步</span></div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>怎么玩</span><span>HOW TO</span></div>
          <p class="tip">普通光点得 10 分。金色菱形是加速食物，得 35 分并短时提速。</p>
          <p class="tip">每吃 3 个光点刷新一块障碍物；撞上石块、自己，或在关闭穿墙时撞墙都会结束。</p>
          <p class="tip">穿墙模式下从一边出去会从另一边回来，但绕不开障碍物。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      tone="loss"
      :title="resultTitle"
      :subtitle="resultSubtitle"
      :lines="resultLines"
      @restart="startGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.snake-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  max-width: 560px;
  margin: 0 auto 13px;
  padding: 0 2px;
}

.turn-info {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
}

.turn-info strong {
  color: var(--text-soft);
  font-weight: 500;
}

.speed {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.board-meta {
  display: flex;
  gap: 12px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

.board-meta span + span::before {
  content: "·";
  margin-right: 12px;
  color: #435149;
}

.snake-modebar {
  display: flex;
  align-items: center;
  gap: 6px;
  width: min(100%, 560px);
  margin: -3px auto 11px;
  padding: 0 2px;
}

.mode-label {
  margin-right: 2px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.snake-modebar button {
  padding: 4px 8px;
  border: 1px solid rgba(var(--line-rgb), 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.02);
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  cursor: pointer;
}

.snake-modebar button.active {
  border-color: rgba(143, 214, 148, 0.36);
  background: rgba(143, 214, 148, 0.08);
  color: #9ee0ab;
}

.boost-tag {
  margin-left: auto;
  color: #f4d380;
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

.snake-stage {
  position: relative;
  width: min(100%, 560px);
  margin: 0 auto;
}

.snake-canvas {
  display: block;
  width: 100%;
  max-width: 100%;
  height: auto;
  border-radius: 14px;
  box-shadow:
    0 24px 60px rgba(0, 0, 0, 0.35),
    0 0 0 1px rgba(143, 214, 148, 0.16);
  touch-action: none;
}

.snake-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: 14px;
  background: rgba(5, 13, 8, 0.68);
  backdrop-filter: blur(4px);
  color: var(--text);
  text-align: center;
}

.snake-overlay .eyebrow {
  color: #8fd694;
  font-size: calc((8px) * var(--text-scale, 1));
}

.snake-overlay h3 {
  font-size: calc((27px) * var(--text-scale, 1));
  font-weight: 500;
}

.snake-overlay p {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.8;
}

.snake-overlay .btn {
  height: 36px;
}

.pause-overlay {
  border: 0;
  cursor: pointer;
  font-family: inherit;
}

.pause-glyph {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border: 1px solid rgba(143, 214, 148, 0.35);
  border-radius: 50%;
  color: #8fd694;
  font-family: var(--font-mono);
  font-size: calc((20px) * var(--text-scale, 1));
}

.pause-overlay strong {
  font-family: var(--font-display);
  font-size: calc((22px) * var(--text-scale, 1));
  font-weight: 500;
}

.pause-overlay > span:last-child {
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.snake-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  max-width: 560px;
  margin: 14px auto 0;
}

.dpad {
  display: grid;
  grid-template-columns: repeat(3, 30px);
  grid-template-rows: repeat(3, 30px);
  gap: 2px;
}

.dpad-btn {
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.025);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: calc((12px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.15s;
}

.dpad-btn:hover {
  border-color: rgba(143, 214, 148, 0.3);
  background: rgba(143, 214, 148, 0.07);
  color: var(--text);
}

.dpad-btn.up {
  grid-column: 2;
  grid-row: 1;
}

.dpad-btn.left {
  grid-column: 1;
  grid-row: 2;
}

.dpad-btn.center {
  grid-column: 2;
  grid-row: 2;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.dpad-btn.right {
  grid-column: 3;
  grid-row: 2;
}

.dpad-btn.down {
  grid-column: 2;
  grid-row: 3;
}

.keyboard-hint {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

kbd {
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  margin-right: 2px;
  padding: 0 3px;
  border: 1px solid rgba(var(--line-rgb), 0.12);
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.tip {
  margin-bottom: 10px;
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.75;
}

.tip:last-child {
  margin-bottom: 0;
}

@media (max-width: 600px) {
  .board-meta span:first-child,
  .speed {
    display: none;
  }

  .snake-controls {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .keyboard-hint {
    align-items: flex-start;
  }
}
</style>
