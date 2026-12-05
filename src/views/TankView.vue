<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import { createTankGame, startTankGame, stepTankGame, tankShoot } from '../games/tank'
import { recordPlay, recordResult, updateBest } from '../lib/stats'
import { sfx } from '../lib/audio'
import { tapFeedback } from '../lib/haptics'
import { useAutoPause } from '../lib/auto-pause'

const BEST_KEY = 'yijian.tank.best.v1'
const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['back'])

const state = ref(createTankGame())
const best = ref(Number(localStorage.getItem(BEST_KEY) || 0))
const result = ref({ show: false })
const resultRecorded = ref(false)
const canvasRef = ref(null)
const stageRef = ref(null)
const input = reactive({ up: false, down: false, left: false, right: false, shoot: false })
const touch = reactive({ up: false, down: false, left: false, right: false, shoot: false })

let ctx = null
let boardPx = 560
let raf = 0
let lastTime = 0
let disposed = false
let resizeObserver = null
let recordedPlay = false

const status = computed(() => state.value.status)
const score = computed(() => state.value.score)
const lives = computed(() => state.value.player.lives)
const level = computed(() => state.value.level)
const baseHp = computed(() => state.value.base.hp)
const boss = computed(() => state.value.enemies.find((enemy) => enemy.boss) ?? null)
const powerLabel = computed(() => {
  const tags = []
  if (state.value.player.rapid > 0) tags.push(`速射 ${Math.ceil(state.value.player.rapid)}s`)
  if (state.value.player.shield > 0) tags.push(`护盾 ${Math.ceil(state.value.player.shield)}s`)
  return tags.join(' · ')
})
const resultLines = computed(() => [
  { label: '本局得分', value: String(state.value.score) },
  { label: '最高分', value: String(best.value) },
  { label: '击毁坦克', value: String(state.value.kills) },
  { label: '到达关卡', value: `第 ${state.value.level} 关` },
])

function reset() {
  state.value = createTankGame()
  Object.assign(input, { up: false, down: false, left: false, right: false, shoot: false })
  Object.assign(touch, { up: false, down: false, left: false, right: false, shoot: false })
  status.value
  resultRecorded.value = false
  result.value = { show: false }
  lastTime = 0
}

function startGame() {
  reset()
  startTankGame(state.value)
  if (!recordedPlay) {
    recordPlay('tank')
    recordedPlay = true
  }
  sfx('click')
}

function saveBest() {
  if (state.value.score > best.value) {
    best.value = state.value.score
    localStorage.setItem(BEST_KEY, String(best.value))
    updateBest('tank', best.value)
  }
}

function finish() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  saveBest()
  recordResult('tank', state.value.status === 'won' ? 'win' : 'loss')
  sfx(state.value.status === 'won' ? 'win' : 'lose')
  result.value = { show: true }
}

function togglePause() {
  if (state.value.status === 'running') state.value.status = 'paused'
  else if (state.value.status === 'paused') state.value.status = 'running'
  lastTime = 0
  sfx('tick')
}

useAutoPause(() => state.value.status === 'running', togglePause)

function fire() {
  if (state.value.status !== 'running') return
  tankShoot(state.value)
}

function keyDir(key, down) {
  const map = {
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right',
  }
  const dir = map[key]
  if (!dir) return false
  touch[dir] = down
  input[dir] = down
  return true
}

function onKeyDown(event) {
  if (event.code === 'Space') {
    event.preventDefault()
    input.shoot = true
    fire()
    return
  }
  if (event.key === 'p' || event.key === 'P') {
    togglePause()
    return
  }
  if (keyDir(event.key, true)) event.preventDefault()
}

function onKeyUp(event) {
  if (event.code === 'Space') {
    input.shoot = false
    return
  }
  keyDir(event.key, false)
}

function setTouch(dir, down) {
  input[dir] = down
  touch[dir] = down
  if (dir === 'shoot' && down) fire()
}

function drawTank(context, tank, color, enemy = false) {
  const cell = boardPx / state.value.arena
  const x = tank.x * cell
  const y = tank.y * cell
  const w = tank.w * cell
  const h = tank.h * cell
  context.save()
  context.fillStyle = enemy ? '#d46d62' : color
  context.fillRect(x + w * 0.14, y + h * 0.52, w * 0.72, h * 0.44)
  context.fillStyle = enemy ? '#f0a08e' : '#b9f0c8'
  context.fillRect(x + w * 0.25, y + h * 0.16, w * 0.5, h * 0.42)
  context.fillStyle = '#14231a'
  context.fillRect(x + w * 0.44, y + h * 0.02, w * 0.12, h * 0.28)
  context.fillStyle = '#101a13'
  context.fillRect(x + w * 0.04, y + h * 0.6, w * 0.18, h * 0.32)
  context.fillRect(x + w * 0.78, y + h * 0.6, w * 0.18, h * 0.32)
  context.restore()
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
  const cell = size / state.value.arena
  context.fillStyle = '#0b1510'
  context.fillRect(0, 0, size, size)
  context.strokeStyle = 'rgba(136, 190, 150, 0.05)'
  context.lineWidth = 1
  for (let i = 1; i < 20; i += 1) {
    context.beginPath()
    context.moveTo((i * size) / 20, 0)
    context.lineTo((i * size) / 20, size)
    context.stroke()
    context.beginPath()
    context.moveTo(0, (i * size) / 20)
    context.lineTo(size, (i * size) / 20)
    context.stroke()
  }

  for (const wall of state.value.walls) {
    const x = wall.x * cell
    const y = wall.y * cell
    const w = wall.w * cell
    const h = wall.h * cell
    if (wall.type === 'steel') {
      context.fillStyle = '#58625b'
      context.fillRect(x, y, w, h)
      context.fillStyle = 'rgba(220, 235, 220, 0.18)'
      context.fillRect(x + 2, y + 2, w - 4, 2)
    } else {
      context.fillStyle = '#8b5b3e'
      context.fillRect(x, y, w, h)
      context.strokeStyle = 'rgba(231, 177, 132, 0.26)'
      context.strokeRect(x + 1, y + 1, w - 2, h - 2)
      for (let row = 0; row < h; row += 8) {
        context.beginPath()
        context.moveTo(x, y + row)
        context.lineTo(x + w, y + row)
        context.stroke()
      }
    }
  }

  const base = state.value.base
  context.fillStyle = base.hp > 0 ? '#d8b96f' : '#5c4b34'
  context.fillRect(base.x * cell, base.y * cell, base.w * cell, base.h * cell)
  context.fillStyle = '#263222'
  context.beginPath()
  context.moveTo((base.x + base.w / 2) * cell, (base.y + 5) * cell)
  context.lineTo((base.x + 8) * cell, (base.y + base.h - 5) * cell)
  context.lineTo((base.x + base.w - 8) * cell, (base.y + base.h - 5) * cell)
  context.closePath()
  context.fill()

  for (const enemy of state.value.enemies) drawTank(context, enemy, '#d46d62', true)
  drawTank(context, state.value.player, '#8fd694')
  for (const pickup of state.value.pickups) {
    const x = (pickup.x + pickup.w / 2) * cell
    const y = (pickup.y + pickup.h / 2) * cell
    const color = pickup.type === 'rapid' ? '#e5a563' : pickup.type === 'shield' ? '#8fb8d8' : '#8fd694'
    context.fillStyle = 'rgba(8, 19, 13, 0.82)'
    context.strokeStyle = color
    context.lineWidth = 2
    context.beginPath()
    context.arc(x, y, Math.max(6, cell * 10), 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = color
    context.font = `700 ${Math.max(9, cell * 14)}px ui-monospace, monospace`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(pickup.type === 'rapid' ? '⚡' : pickup.type === 'shield' ? '◇' : '+', x, y)
  }
  const bossTank = boss.value
  if (bossTank) {
    const width = boardPx * 0.4
    const x = boardPx / 2 - width / 2
    const y = boardPx * 0.035
    context.fillStyle = 'rgba(8, 19, 13, 0.72)'
    context.fillRect(x, y, width, 8)
    context.fillStyle = '#d46d62'
    context.fillRect(x, y, width * Math.max(0, bossTank.hp / bossTank.maxHp), 8)
    context.strokeStyle = 'rgba(240, 160, 142, 0.55)'
    context.strokeRect(x, y, width, 8)
  }
  for (const bullet of state.value.bullets) {
    context.fillStyle = bullet.owner === 'player' ? '#f0d58a' : '#ef9b88'
    context.beginPath()
    context.arc((bullet.x + 3) * cell, (bullet.y + 3) * cell, Math.max(2, cell * 2.6), 0, Math.PI * 2)
    context.fill()
  }
}

function frame(time) {
  if (disposed) return
  if (!lastTime) lastTime = time
  const dt = Math.min(0.05, (time - lastTime) / 1000)
  lastTime = time
  if (state.value.status === 'running') {
    stepTankGame(state.value, input, dt)
    if (state.value.status === 'over' || state.value.status === 'won') finish()
    if (state.value.notice) {
      sfx('tick')
      state.value.notice = ''
    }
  }
  draw()
  raf = requestAnimationFrame(frame)
}

function resize() {
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  if (rect.width < 10) return
  boardPx = Math.floor(Math.min(rect.width, 520, Math.max(220, window.innerHeight * 0.55)))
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
      <button class="btn btn-sm" type="button" @click="startGame">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main tank-main">
        <div class="tank-topline">
          <span class="status-dot" :class="{ thinking: status === 'running' }"></span>
          <strong>{{ status === 'running' ? '守卫基地' : status === 'paused' ? '已暂停' : status === 'ready' ? '等待开始' : '本局结束' }}</strong>
          <span class="tank-meta">得分 {{ score }} · 生命 {{ lives }} · 基地 {{ baseHp }} · 第 {{ level }} 关{{ powerLabel ? ' · ' + powerLabel : '' }}</span>
        </div>

        <div ref="stageRef" class="tank-stage">
          <canvas ref="canvasRef" class="tank-canvas" aria-label="坦克大战游戏区域"></canvas>
          <div v-if="status === 'ready'" class="tank-overlay">
            <span class="eyebrow">TANK DEFENSE</span>
            <h3>守住基地</h3>
            <p>方向键 / WASD 移动，空格开火。<br />砖墙可打穿，钢墙挡炮弹。摧毁全部敌坦进入下一关。</p>
            <button class="btn btn-primary" type="button" @click="startGame">开始游戏</button>
          </div>
          <button v-else-if="status === 'paused'" class="tank-overlay" type="button" @click="togglePause">
            <span class="eyebrow">PAUSED</span>
            <h3>已暂停</h3>
            <p>点击或按 P 继续</p>
          </button>
        </div>

        <div class="tank-controls">
          <div class="tank-dpad">
            <button type="button" class="up" @pointerdown.prevent="setTouch('up', true)" @pointerup="setTouch('up', false)" @pointerleave="setTouch('up', false)">↑</button>
            <button type="button" class="left" @pointerdown.prevent="setTouch('left', true)" @pointerup="setTouch('left', false)" @pointerleave="setTouch('left', false)">←</button>
            <button type="button" class="pause" @click="togglePause">Ⅱ</button>
            <button type="button" class="right" @pointerdown.prevent="setTouch('right', true)" @pointerup="setTouch('right', false)" @pointerleave="setTouch('right', false)">→</button>
            <button type="button" class="down" @pointerdown.prevent="setTouch('down', true)" @pointerup="setTouch('down', false)" @pointerleave="setTouch('down', false)">↓</button>
          </div>
          <button class="tank-fire" type="button" @pointerdown.prevent="setTouch('shoot', true)" @pointerup="setTouch('shoot', false)" @pointerleave="setTouch('shoot', false)">开火</button>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>战场</span><span>BATTLE</span></div>
          <div class="side-row"><span class="label">关卡</span><span class="value">第 {{ level }} 关</span></div>
          <div class="side-row"><span class="label">得分</span><span class="value">{{ score }}</span></div>
          <div class="side-row"><span class="label">击毁</span><span class="value">{{ state.kills }}</span></div>
          <div class="side-row"><span class="label">生命</span><span class="value">{{ lives }}</span></div>
          <div class="side-row"><span class="label">基地</span><span class="value">{{ baseHp }} / 3</span></div>
          <div v-if="boss" class="side-row"><span class="label">Boss</span><span class="value">{{ boss.hp }} / {{ boss.maxHp }}</span></div>
          <div v-if="powerLabel" class="side-row"><span class="label">道具</span><span class="value">{{ powerLabel }}</span></div>
        </div>
        <div class="side-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p class="tip">击毁全部敌坦进入下一关，共 3 关。基地被击毁或生命耗尽即结束。</p>
          <p class="tip">砖墙可以被炮弹打穿，钢墙只能绕开。击毁敌坦有几率掉落速射、护盾或基地修复。</p>
          <p class="tip">第三关会出现 Boss，发射三向炮弹。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="state.status === 'won' ? 'win' : 'loss'"
      :title="state.status === 'won' ? '基地守住了' : state.cause === 'base' ? '基地被摧毁' : '坦克被击毁'"
      :subtitle="`共击毁 ${state.kills} 辆敌坦 · 到达第 ${state.level} 关`"
      :lines="resultLines"
      @restart="startGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.tank-main { padding: 12px; }
.tank-topline {
  display: flex; align-items: center; gap: 8px; max-width: 520px; margin: 0 auto 10px;
  color: var(--muted); font-size: calc((11px) * var(--text-scale, 1));
}
.tank-topline strong { color: var(--text-soft); font-weight: 500; }
.tank-meta { margin-left: auto; color: var(--faint); font-family: var(--font-mono); font-size: calc((8px) * var(--text-scale, 1)); }
.tank-stage { position: relative; width: min(100%, 520px); margin: 0 auto; }
.tank-canvas { display: block; margin: 0 auto; border: 1px solid rgba(var(--line-rgb), 0.18); border-radius: 12px; background: #0b1510; touch-action: none; }
.tank-overlay {
  position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  border: 0; border-radius: 12px; background: rgba(9, 18, 13, 0.84); color: var(--text); text-align: center; cursor: pointer;
}
.tank-overlay h3 { margin: 0; font-family: var(--font-display); font-size: calc((22px) * var(--text-scale, 1)); font-weight: 500; }
.tank-overlay p { margin: 0; color: var(--muted); font-size: calc((10px) * var(--text-scale, 1)); line-height: 1.8; }
.tank-overlay .btn { margin-top: 4px; height: 36px; }
.tank-controls { display: flex; align-items: center; justify-content: center; gap: 28px; max-width: 520px; margin: 12px auto 0; }
.tank-dpad { display: grid; grid-template-columns: repeat(3, 38px); grid-template-rows: repeat(3, 32px); gap: 3px; }
.tank-dpad button { border: 1px solid rgba(143, 214, 148, 0.18); border-radius: 7px; background: rgba(255, 255, 255, 0.025); color: var(--text-soft); font-family: var(--font-mono); cursor: pointer; }
.tank-dpad .up { grid-column: 2; grid-row: 1; }
.tank-dpad .left { grid-column: 1; grid-row: 2; }
.tank-dpad .pause { grid-column: 2; grid-row: 2; }
.tank-dpad .right { grid-column: 3; grid-row: 2; }
.tank-dpad .down { grid-column: 2; grid-row: 3; }
.tank-fire { width: 68px; height: 46px; border: 1px solid rgba(229, 165, 99, 0.42); border-radius: 10px; background: rgba(229, 165, 99, 0.1); color: #e5a563; font-size: calc((13px) * var(--text-scale, 1)); cursor: pointer; }
.tank-fire:active { background: rgba(229, 165, 99, 0.2); }
@media (max-width: 900px) { .tank-controls { gap: 14px; } .tank-dpad { transform: scale(0.9); } }
</style>
