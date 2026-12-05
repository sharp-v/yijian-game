<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import { useAutoPause } from '../lib/auto-pause'
import {
  TETRIS_COLS,
  TETRIS_ROWS,
  createGame,
  getDropInterval,
  ghostY,
  hardDrop,
  holdPiece,
  lockPiece,
  move,
  rotate,
  softDrop,
  togglePause,
  boardCellColor,
} from '../games/tetris'
import { recordPlay } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.tetris.best.v1'
const CELL = 30
const canvas = ref(null)
const nextCanvas = ref(null)
const holdCanvas = ref(null)
const score = ref(0)
const lines = ref(0)
const level = ref(1)
const over = ref(false)
const paused = ref(false)
const best = ref(0)
const started = ref(false)

let game = null
let ctx = null
let nextCtx = null
let holdCtx = null
let raf = 0
let lastTime = 0
let dropAcc = 0

const speedLabel = computed(() => `${Math.round(1000 / getDropInterval({ level: level.value }))} 格/秒`)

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

function setupCanvas(target, width, height) {
  if (!target) return null
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  target.width = width * dpr
  target.height = height * dpr
  target.style.width = `${width}px`
  target.style.height = `${height}px`
  const context = target.getContext('2d')
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  return context
}

function drawCell(context, x, y, color, size = CELL, ghost = false) {
  const px = x * size
  const py = y * size
  if (ghost) {
    context.strokeStyle = 'rgba(196, 229, 205, 0.45)'
    context.lineWidth = 1
    context.strokeRect(px + 2.5, py + 2.5, size - 5, size - 5)
    return
  }
  context.fillStyle = color
  context.globalAlpha = 0.92
  context.fillRect(px + 1, py + 1, size - 2, size - 2)
  context.globalAlpha = 1
  context.fillStyle = 'rgba(255, 255, 255, 0.22)'
  context.fillRect(px + 3, py + 3, size - 6, 2)
  context.fillStyle = 'rgba(0, 0, 0, 0.18)'
  context.fillRect(px + 3, py + size - 5, size - 6, 2)
}

function drawBoard() {
  if (!ctx) return
  ctx.clearRect(0, 0, TETRIS_COLS * CELL, TETRIS_ROWS * CELL)
  ctx.fillStyle = '#09130f'
  ctx.fillRect(0, 0, TETRIS_COLS * CELL, TETRIS_ROWS * CELL)

  ctx.strokeStyle = 'rgba(177, 214, 188, 0.07)'
  ctx.lineWidth = 1
  for (let x = 1; x < TETRIS_COLS; x += 1) {
    ctx.beginPath()
    ctx.moveTo(x * CELL, 0)
    ctx.lineTo(x * CELL, TETRIS_ROWS * CELL)
    ctx.stroke()
  }
  for (let y = 1; y < TETRIS_ROWS; y += 1) {
    ctx.beginPath()
    ctx.moveTo(0, y * CELL)
    ctx.lineTo(TETRIS_COLS * CELL, y * CELL)
    ctx.stroke()
  }

  if (!game) return
  for (let y = 0; y < TETRIS_ROWS; y += 1) {
    for (let x = 0; x < TETRIS_COLS; x += 1) {
      const type = game.board[y][x]
      if (type) drawCell(ctx, x, y, boardCellColor(type))
    }
  }

  if (game.active && !game.over) {
    const ghost = ghostY(game)
    if (ghost !== game.active.y) {
      for (let y = 0; y < game.active.matrix.length; y += 1) {
        for (let x = 0; x < game.active.matrix[y].length; x += 1) {
          if (game.active.matrix[y][x]) drawCell(ctx, game.active.x + x, ghost + y, '', CELL, true)
        }
      }
    }
    for (let y = 0; y < game.active.matrix.length; y += 1) {
      for (let x = 0; x < game.active.matrix[y].length; x += 1) {
        if (game.active.matrix[y][x]) drawCell(ctx, game.active.x + x, game.active.y + y, game.active.color)
      }
    }
  }

  if (game.over) {
    ctx.fillStyle = 'rgba(5, 12, 8, 0.72)'
    ctx.fillRect(0, 0, TETRIS_COLS * CELL, TETRIS_ROWS * CELL)
    ctx.fillStyle = '#e9e0cd'
    ctx.font = '500 26px "Noto Serif SC", serif'
    ctx.textAlign = 'center'
    ctx.fillText('游戏结束', (TETRIS_COLS * CELL) / 2, 300)
    ctx.fillStyle = 'rgba(199, 224, 205, 0.55)'
    ctx.font = '11px "DM Mono", monospace'
    ctx.fillText('按 Enter 重新开始', (TETRIS_COLS * CELL) / 2, 326)
  }
}

function drawMini(context, type, width = 96, height = 96) {
  if (!context) return
  context.clearRect(0, 0, width, height)
  context.fillStyle = '#0a1510'
  context.fillRect(0, 0, width, height)
  if (!type) return
  const shape = { type, matrix: null }
  const matrix = getPreviewMatrix(type)
  const size = 18
  const cols = matrix.length
  const offsetX = (width - cols * size) / 2
  const offsetY = (height - cols * size) / 2
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (matrix[y][x]) {
        context.fillStyle = boardCellColor(type)
        context.fillRect(offsetX + x * size + 1, offsetY + y * size + 1, size - 2, size - 2)
      }
    }
  }
  void shape
}

const PREVIEWS = {
  I: [[0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
}

function getPreviewMatrix(type) {
  return PREVIEWS[type] ?? PREVIEWS.T
}

function syncStats() {
  if (!game) return
  score.value = game.score
  lines.value = game.lines
  level.value = game.level
  over.value = game.over
  paused.value = game.paused
  if (game.score > best.value) best.value = game.score
}

function drawAll() {
  drawBoard()
  drawMini(nextCtx, game?.next?.[0])
  drawMini(holdCtx, game?.hold)
}

function tick(time) {
  if (!lastTime) lastTime = time
  const dt = time - lastTime
  lastTime = time
  if (game && started.value && !game.over && !game.paused) {
    dropAcc += dt
    if (dropAcc >= getDropInterval(game)) {
      dropAcc = 0
      softDrop(game)
      syncStats()
      if (game.over) {
        saveBest()
        sfx('lose')
      }
    }
  }
  drawAll()
  raf = requestAnimationFrame(tick)
}

function startGame() {
  game = createGame()
  started.value = true
  dropAcc = 0
  lastTime = 0
  score.value = 0
  lines.value = 0
  level.value = 1
  over.value = false
  paused.value = false
  recordPlay('tetris')
  drawAll()
}

function restart() {
  startGame()
}

function pauseToggle() {
  if (!game || game.over) return
  togglePause(game)
  paused.value = game.paused
}

useAutoPause(
  () => started.value && Boolean(game) && !game.over && !game.paused,
  pauseToggle,
)

function afterAction() {
  if (!game) return
  syncStats()
  if (game.over) {
    saveBest()
  }
  drawAll()
}

function act(action) {
  if (!game || game.over || game.paused) return
  if (action === 'left') move(game, -1, 0)
  else if (action === 'right') move(game, 1, 0)
  else if (action === 'down') softDrop(game)
  else if (action === 'rotate') rotate(game, 1)
  else if (action === 'drop') hardDrop(game)
  else if (action === 'hold') holdPiece(game)
  sfx(action === 'drop' ? 'capture' : 'tick')
  afterAction()
}

function onKey(event) {
  if (event.key === 'Enter' && game?.over) {
    event.preventDefault()
    restart()
    return
  }
  if (event.key === 'p' || event.key === 'P') {
    event.preventDefault()
    pauseToggle()
    return
  }
  const map = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowDown: 'down',
    ArrowUp: 'rotate',
    ' ': 'drop',
    c: 'hold',
    C: 'hold',
  }
  const action = map[event.key]
  if (!action) return
  event.preventDefault()
  act(action)
}

onMounted(() => {
  best.value = readBest()
  ctx = setupCanvas(canvas.value, TETRIS_COLS * CELL, TETRIS_ROWS * CELL)
  nextCtx = setupCanvas(nextCanvas.value, 96, 96)
  holdCtx = setupCanvas(holdCanvas.value, 96, 96)
  startGame()
  window.addEventListener('keydown', onKey)
  raf = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('keydown', onKey)
  saveBest()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="pauseToggle">{{ paused ? '继续' : '暂停' }}</button>
      <button class="btn btn-sm" type="button" @click="restart">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main tetris-main">
        <div class="tetris-stage">
          <div class="tetris-board-wrap">
            <canvas ref="canvas" class="tetris-canvas"></canvas>
            <div v-if="paused && !over" class="tetris-pause">
              <span>已暂停</span>
              <button class="btn btn-sm" type="button" @click="pauseToggle">继续</button>
            </div>
          </div>

          <aside class="tetris-side">
            <div class="tetris-stat">
              <span class="eyebrow">SCORE</span>
              <strong>{{ score.toLocaleString() }}</strong>
              <em>最高 {{ best.toLocaleString() }}</em>
            </div>
            <div class="tetris-mini-row">
              <div class="tetris-stat small">
                <span class="eyebrow">LINES</span>
                <strong>{{ lines }}</strong>
              </div>
              <div class="tetris-stat small">
                <span class="eyebrow">LEVEL</span>
                <strong>{{ level }}</strong>
              </div>
            </div>
            <div class="tetris-preview">
              <span class="eyebrow">NEXT</span>
              <canvas ref="nextCanvas" class="mini-canvas"></canvas>
            </div>
            <div class="tetris-preview">
              <span class="eyebrow">HOLD</span>
              <canvas ref="holdCanvas" class="mini-canvas"></canvas>
            </div>
            <div class="tetris-speed">{{ speedLabel }}</div>
          </aside>
        </div>

        <div class="tetris-controls">
          <div class="tetris-key-hints">
            <span><kbd>←</kbd><kbd>→</kbd> 移动</span>
            <span><kbd>↑</kbd> 旋转</span>
            <span><kbd>↓</kbd> 软降</span>
            <span><kbd>Space</kbd> 硬降</span>
            <span><kbd>C</kbd> 暂存</span>
            <span><kbd>P</kbd> 暂停</span>
          </div>
          <div class="tetris-touch">
            <button type="button" @click="act('left')">←</button>
            <button type="button" @click="act('rotate')">↻</button>
            <button type="button" @click="act('right')">→</button>
            <button type="button" @click="act('down')">↓</button>
            <button type="button" class="wide" @click="act('drop')">落下</button>
            <button type="button" @click="act('hold')">存</button>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>俄罗斯方块</span><span>TETRIS</span></div>
          <div class="side-row"><span class="label">当前得分</span><span class="value">{{ score.toLocaleString() }}</span></div>
          <div class="side-row"><span class="label">消除行数</span><span class="value">{{ lines }}</span></div>
          <div class="side-row"><span class="label">等级</span><span class="value">{{ level }}</span></div>
          <div class="side-row"><span class="label">历史最高</span><span class="value">{{ best.toLocaleString() }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>七种方块落下，填满一整行即可消除。一次消四行得分最高。</p>
          <p>每消除 10 行升一级，下落会越来越快。按 P 可以暂停。</p>
        </div>
      </aside>
    </div>
  </GameShell>
</template>

<style scoped>
.tetris-main {
  padding: 16px;
}

.tetris-stage {
  display: flex;
  justify-content: center;
  gap: 22px;
  max-width: 560px;
  margin: 0 auto;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(420px 300px at 50% 0%, rgba(64, 141, 105, 0.2), transparent 70%),
    linear-gradient(155deg, #16281f, #0c1712);
  box-shadow: var(--shadow-lg);
}

.tetris-board-wrap {
  position: relative;
  flex: 0 0 auto;
  border: 1px solid rgba(210, 235, 216, 0.14);
  border-radius: 9px;
  overflow: hidden;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3);
}

.tetris-canvas {
  display: block;
  width: 300px;
  height: 600px;
}

.tetris-pause {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: rgba(5, 13, 9, 0.72);
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((23px) * var(--text-scale, 1));
  letter-spacing: 0.12em;
  backdrop-filter: blur(2px);
}

.tetris-side {
  display: flex;
  flex-direction: column;
  gap: 9px;
  width: 122px;
}

.tetris-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 9px 10px;
  border: 1px solid rgba(216, 237, 219, 0.08);
  border-radius: 8px;
  background: rgba(8, 20, 14, 0.28);
}

.tetris-stat .eyebrow {
  color: rgba(199, 224, 205, 0.38);
  font-size: calc((8px) * var(--text-scale, 1));
}

.tetris-stat strong {
  color: #e8e0cd;
  font-family: var(--font-mono);
  font-size: calc((24px) * var(--text-scale, 1));
  font-weight: 400;
  line-height: 1.1;
}

.tetris-stat em {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.tetris-stat.small strong {
  font-size: calc((18px) * var(--text-scale, 1));
}

.tetris-mini-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.tetris-preview {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border: 1px solid rgba(216, 237, 219, 0.08);
  border-radius: 8px;
  background: rgba(8, 20, 14, 0.28);
}

.mini-canvas {
  width: 96px;
  height: 96px;
  align-self: center;
}

.tetris-speed {
  margin-top: auto;
  padding: 5px 7px;
  color: rgba(199, 224, 205, 0.35);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  text-align: right;
}

.tetris-controls {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 15px;
  padding: 14px 4px 0;
}

.tetris-key-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.tetris-key-hints span {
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

.tetris-touch {
  display: none;
  gap: 5px;
}

.tetris-touch button {
  height: 34px;
  min-width: 35px;
  border: 1px solid rgba(220, 238, 224, 0.15);
  border-radius: 6px;
  background: rgba(8, 20, 14, 0.35);
  color: var(--text-soft);
  font-size: calc((13px) * var(--text-scale, 1));
  cursor: pointer;
}

.tetris-touch .wide {
  min-width: 54px;
  font-size: calc((10px) * var(--text-scale, 1));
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

@media (max-width: 980px) {
  .tetris-stage {
    gap: 12px;
    padding: 12px;
  }

  .tetris-side {
    width: 110px;
  }

  .tetris-controls {
    flex-direction: column;
    align-items: stretch;
  }

  .tetris-touch {
    display: flex;
    justify-content: center;
  }
}

@media (max-width: 620px) {
  .tetris-main {
    padding: 8px;
  }

  .tetris-stage {
    flex-direction: column;
    align-items: center;
  }

  .tetris-side {
    flex-direction: row;
    flex-wrap: wrap;
    width: 300px;
  }

  .tetris-stat {
    flex: 1;
  }

  .tetris-mini-row {
    flex: 1;
  }

  .tetris-preview {
    flex: 1;
    align-items: center;
  }

  .mini-canvas {
    width: 74px;
    height: 74px;
  }

  .tetris-speed {
    width: 100%;
    margin-top: 0;
  }
}
</style>
