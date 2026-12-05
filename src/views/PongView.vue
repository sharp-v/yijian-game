<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import { PONG_HEIGHT, PONG_WIDTH, createPongGame, startPong, stepPong, togglePongMode } from '../games/pong'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'
import { tapFeedback } from '../lib/haptics'
import { useAutoPause } from '../lib/auto-pause'

const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['back'])

const mode = ref('ai')
const state = ref(createPongGame({ mode: mode.value }))
const result = ref({ show: false })
const resultRecorded = ref(false)
const canvasRef = ref(null)
const stageRef = ref(null)
const input = reactive({ leftUp: false, leftDown: false, rightUp: false, rightDown: false })

let ctx = null
let boardPx = 860
let boardHeight = 484
let raf = 0
let lastTime = 0
let disposed = false
let resizeObserver = null
let recordedPlay = false

const status = computed(() => state.value.status)
const score = computed(() => state.value.score)
const winner = computed(() => state.value.winner)
const modeLabel = computed(() => (mode.value === 'ai' ? '人机对战' : '双人同屏'))
const resultLines = computed(() => [
  { label: '最终比分', value: `${state.value.score.left} : ${state.value.score.right}` },
  { label: '模式', value: modeLabel.value },
  { label: '局点', value: `先到 ${state.value.target} 分` },
])

function reset() {
  state.value = createPongGame({ mode: mode.value })
  Object.assign(input, { leftUp: false, leftDown: false, rightUp: false, rightDown: false })
  resultRecorded.value = false
  result.value = { show: false }
  lastTime = 0
}

function startGame() {
  reset()
  startPong(state.value)
  if (!recordedPlay) {
    recordPlay('pong')
    recordedPlay = true
  }
  sfx('click')
}

function switchMode() {
  if (state.value.status === 'running') return
  mode.value = mode.value === 'ai' ? 'local' : 'ai'
  reset()
  sfx('tick')
}

function finish() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  const won = state.value.winner === 'left'
  recordResult('pong', won ? 'win' : 'loss')
  sfx(won ? 'win' : 'lose')
  result.value = { show: true }
}

function togglePause() {
  if (state.value.status === 'running') state.value.status = 'paused'
  else if (state.value.status === 'paused') state.value.status = 'running'
  lastTime = 0
  sfx('tick')
}

useAutoPause(() => state.value.status === 'running', togglePause)

function onKeyDown(event) {
  if (event.key === 'p' || event.key === 'P') {
    togglePause()
    return
  }
  if (state.value.status !== 'running') return
  if (event.key === 'w' || event.key === 'W') input.leftUp = true
  else if (event.key === 's' || event.key === 'S') input.leftDown = true
  else if (event.key === 'ArrowUp') input.rightUp = true
  else if (event.key === 'ArrowDown') input.rightDown = true
  else return
  event.preventDefault()
}

function onKeyUp(event) {
  if (event.key === 'w' || event.key === 'W') input.leftUp = false
  else if (event.key === 's' || event.key === 'S') input.leftDown = false
  else if (event.key === 'ArrowUp') input.rightUp = false
  else if (event.key === 'ArrowDown') input.rightDown = false
}

function onPointerMove(event) {
  if (state.value.status !== 'running' || event.pointerType === 'mouse' && event.buttons === 0) return
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const scale = PONG_HEIGHT / rect.height
  const y = (event.clientY - rect.top) * scale
  const side = event.clientX - rect.left < rect.width / 2 ? 'left' : 'right'
  if (mode.value === 'ai' || side === 'left') {
    state.value.paddle.left.y = clampPaddle(y - state.value.paddle.left.h / 2 + 0, 'left')
  }
  if (mode.value === 'local' && side === 'right') {
    state.value.paddle.right.y = clampPaddle(y - state.value.paddle.right.h / 2, 'right')
  }
}

function clampPaddle(y, side) {
  const paddle = side === 'left' ? state.value.paddle.left : state.value.paddle.right
  return Math.max(0, Math.min(PONG_HEIGHT - paddle.h, y))
}

function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  if (!ctx) ctx = canvas.getContext('2d')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (canvas.width !== Math.round(boardPx * dpr)) {
    canvas.width = Math.round(boardPx * dpr)
    canvas.height = Math.round(boardHeight * dpr)
    canvas.style.width = `${boardPx}px`
    canvas.style.height = `${boardHeight}px`
  }
  const context = ctx
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  const sx = boardPx / PONG_WIDTH
  const sy = boardHeight / PONG_HEIGHT
  context.fillStyle = '#08130d'
  context.fillRect(0, 0, boardPx, boardHeight)
  context.strokeStyle = 'rgba(143, 214, 148, 0.2)'
  context.lineWidth = 2
  context.setLineDash([7, 9])
  context.beginPath()
  context.moveTo(boardPx / 2, 0)
  context.lineTo(boardPx / 2, boardHeight)
  context.stroke()
  context.setLineDash([])
  context.strokeStyle = 'rgba(143, 214, 148, 0.12)'
  context.strokeRect(1, 1, boardPx - 2, boardHeight - 2)

  context.fillStyle = '#8fd694'
  context.fillRect(state.value.paddle.left.x * sx, state.value.paddle.left.y * sy, state.value.paddle.left.w * sx, state.value.paddle.left.h * sy)
  context.fillStyle = mode.value === 'local' ? '#e2b96f' : '#e2b96f'
  context.fillRect(state.value.paddle.right.x * sx, state.value.paddle.right.y * sy, state.value.paddle.right.w * sx, state.value.paddle.right.h * sy)

  const ball = state.value.ball
  context.fillStyle = '#f0e2b5'
  context.beginPath()
  context.arc((ball.x + ball.w / 2) * sx, (ball.y + ball.h / 2) * sy, Math.max(3, (ball.w / 2) * sx), 0, Math.PI * 2)
  context.fill()

  context.fillStyle = 'rgba(240, 226, 181, 0.9)'
  context.font = `600 ${Math.max(18, 34 * sx)}px ui-monospace, monospace`
  context.textAlign = 'center'
  context.fillText(String(state.value.score.left), boardPx / 2 - 70 * sx, 52 * sy)
  context.fillText(String(state.value.score.right), boardPx / 2 + 70 * sx, 52 * sy)
}

function frame(time) {
  if (disposed) return
  if (!lastTime) lastTime = time
  const dt = Math.min(0.05, (time - lastTime) / 1000)
  lastTime = time
  if (state.value.status === 'running') {
    stepPong(state.value, input, dt)
    if (state.value.status === 'over') finish()
  }
  draw()
  raf = requestAnimationFrame(frame)
}

function resize() {
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  if (rect.width < 10) return
  boardPx = Math.floor(Math.min(rect.width, 860, Math.max(420, (window.innerHeight - 170) * (16 / 9))))
  boardHeight = Math.floor(boardPx * (9 / 16))
  draw()
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  requestAnimationFrame(() => {
    resize()
    resizeObserver = new ResizeObserver(resize)
    if (stageRef.value) resizeObserver.observe(stageRef.value)
  })
  raf = requestAnimationFrame(frame)
})

onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  resizeObserver?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
})
</script>

<template>
  <GameShell :game="props.game" class="compact-landscape" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" :disabled="status === 'running'" @click="switchMode">{{ modeLabel }}</button>
      <button class="btn btn-sm" type="button" @click="startGame">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main pong-main">
        <div class="pong-topline">
          <span class="status-dot" :class="{ thinking: status === 'running' }"></span>
          <strong>{{ status === 'running' ? modeLabel : status === 'paused' ? '已暂停' : status === 'ready' ? '等待开始' : '本局结束' }}</strong>
          <span class="pong-meta">先到 {{ state.target }} 分 · {{ score.left }} : {{ score.right }}</span>
        </div>

        <div ref="stageRef" class="pong-stage">
          <canvas
            ref="canvasRef"
            class="pong-canvas"
            aria-label="乒乓球游戏区域"
            @pointermove.prevent="onPointerMove"
            @pointerdown.prevent="onPointerMove"
          ></canvas>
          <div v-if="status === 'ready'" class="pong-overlay">
            <span class="eyebrow">PONG</span>
            <h3>乒乓球</h3>
            <p>W / S 移动左拍，方向键移动右拍。<br />人机模式用任意一侧拖动；双人同屏左半区拖左拍、右半区拖右拍。</p>
            <button class="btn btn-primary" type="button" @click="startGame">开始游戏</button>
          </div>
          <button v-else-if="status === 'paused'" class="pong-overlay" type="button" @click="togglePause">
            <span class="eyebrow">PAUSED</span>
            <h3>已暂停</h3>
            <p>点击或按 P 继续</p>
          </button>
        </div>

        <div class="pong-controls">
          <span class="pong-hint">W / S 左拍</span>
          <button type="button" class="pong-pause" @click="togglePause">Ⅱ</button>
          <span class="pong-hint">{{ mode === 'local' ? '↑ / ↓ 右拍' : '拖动或方向键' }}</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>比分</span><span>SCORE</span></div>
          <div class="side-row"><span class="label">左拍</span><span class="value">{{ score.left }}</span></div>
          <div class="side-row"><span class="label">右拍</span><span class="value">{{ score.right }}</span></div>
          <div class="side-row"><span class="label">模式</span><span class="value">{{ modeLabel }}</span></div>
          <div class="side-row"><span class="label">局点</span><span class="value">{{ state.target }}</span></div>
        </div>
        <div class="side-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p class="tip">球拍击球位置越靠边，反弹角度越大。每次接球球速都会提升。</p>
          <p class="tip">先到 7 分获胜。人机模式下右侧球拍会自动追球。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="winner === 'left' ? 'win' : 'loss'"
      :title="winner === 'left' ? '赢下这一局' : '这局输了'"
      :subtitle="`${score.left} : ${score.right} · ${modeLabel}`"
      :lines="resultLines"
      @restart="startGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.pong-main { padding: 12px; }
.pong-topline {
  display: flex; align-items: center; gap: 8px; max-width: 860px; margin: 0 auto 10px;
  color: var(--muted); font-size: calc((11px) * var(--text-scale, 1));
}
.pong-topline strong { color: var(--text-soft); font-weight: 500; }
.pong-meta { margin-left: auto; color: var(--faint); font-family: var(--font-mono); font-size: calc((8px) * var(--text-scale, 1)); }
.pong-stage { position: relative; width: min(100%, 860px); margin: 0 auto; }
.pong-canvas { display: block; margin: 0 auto; border: 1px solid rgba(var(--line-rgb), 0.18); border-radius: 12px; background: #08130d; touch-action: none; }
.pong-overlay {
  position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  border: 0; border-radius: 12px; background: rgba(9, 18, 13, 0.86); color: var(--text); text-align: center; cursor: pointer;
}
.pong-overlay h3 { margin: 0; font-family: var(--font-display); font-size: calc((22px) * var(--text-scale, 1)); font-weight: 500; }
.pong-overlay p { margin: 0; color: var(--muted); font-size: calc((10px) * var(--text-scale, 1)); line-height: 1.8; }
.pong-overlay .btn { margin-top: 4px; height: 36px; }
.pong-controls { display: flex; align-items: center; justify-content: space-between; max-width: 860px; margin: 10px auto 0; color: var(--faint); font-size: calc((9px) * var(--text-scale, 1)); }
.pong-pause { min-width: 42px; height: 30px; border: 1px solid rgba(143, 214, 148, 0.2); border-radius: 7px; background: rgba(255, 255, 255, 0.025); color: var(--text-soft); cursor: pointer; }
@media (max-width: 900px) { .pong-controls { font-size: 8px; } }
</style>
