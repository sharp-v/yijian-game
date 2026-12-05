<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import { RUN_GROUND, RUN_HEIGHT, RUN_WIDTH, createRunGun, startRunGun, stepRunGun } from '../games/rungun'
import { recordPlay, recordResult, updateBest } from '../lib/stats'
import { sfx } from '../lib/audio'
import { tapFeedback } from '../lib/haptics'
import { useAutoPause } from '../lib/auto-pause'

const BEST_KEY = 'yijian.rungun.best.v1'
const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['back'])

const state = ref(createRunGun())
const best = ref(Number(localStorage.getItem(BEST_KEY) || 0))
const result = ref({ show: false })
const resultRecorded = ref(false)
const canvasRef = ref(null)
const stageRef = ref(null)
const input = reactive({ left: false, right: false, shoot: false, jump: false })

let ctx = null
let boardPx = 720
let boardHeight = 360
let raf = 0
let lastTime = 0
let disposed = false
let resizeObserver = null
let recordedPlay = false

const status = computed(() => state.value.status)
const score = computed(() => state.value.score)
const lives = computed(() => state.value.player.lives)
const level = computed(() => state.value.level)
const boss = computed(() => state.value.enemies.find((enemy) => enemy.boss) ?? null)
const powerLabel = computed(() => (state.value.player.rapid > 0 ? `速射 ${Math.ceil(state.value.player.rapid)}s` : ''))
const resultLines = computed(() => [
  { label: '本局得分', value: String(state.value.score) },
  { label: '最高分', value: String(best.value) },
  { label: '击倒敌人', value: String(state.value.kills) },
  { label: '到达关卡', value: `第 ${state.value.level} 关` },
])

function reset() {
  state.value = createRunGun()
  Object.assign(input, { left: false, right: false, shoot: false, jump: false })
  resultRecorded.value = false
  result.value = { show: false }
  lastTime = 0
}

function startGame() {
  reset()
  startRunGun(state.value)
  if (!recordedPlay) {
    recordPlay('rungun')
    recordedPlay = true
  }
  sfx('click')
}

function saveBest() {
  if (state.value.score > best.value) {
    best.value = state.value.score
    localStorage.setItem(BEST_KEY, String(best.value))
    updateBest('rungun', best.value)
  }
}

function finish() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  saveBest()
  recordResult('rungun', state.value.status === 'won' ? 'win' : 'loss')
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

function queueJump() {
  input.jump = true
  tapFeedback(6)
}

function onKeyDown(event) {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
    event.preventDefault()
    input.left = true
  } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
    event.preventDefault()
    input.right = true
  } else if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
    event.preventDefault()
    queueJump()
  } else if (event.code === 'Space') {
    event.preventDefault()
    input.shoot = true
  } else if (event.key === 'p' || event.key === 'P') {
    togglePause()
  }
}

function onKeyUp(event) {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') input.left = false
  else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') input.right = false
  else if (event.code === 'Space') input.shoot = false
}

function setTouch(key, down) {
  if (key === 'jump') {
    if (down) queueJump()
    return
  }
  input[key] = down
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
  const scale = boardPx / RUN_WIDTH
  const w = boardWidth()
  const h = boardHeight

  const sky = context.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#1b2b25')
  sky.addColorStop(1, '#0b1711')
  context.fillStyle = sky
  context.fillRect(0, 0, w, h)
  context.fillStyle = 'rgba(213, 238, 218, 0.035)'
  for (let i = 0; i < 12; i += 1) {
    context.fillRect((i * 97 + 20) * scale, (18 + (i % 4) * 10) * scale, 2 * scale, 2 * scale)
  }
  context.fillStyle = '#1b3a2a'
  context.fillRect(0, RUN_GROUND * scale, w, (RUN_HEIGHT - RUN_GROUND) * scale)
  context.strokeStyle = 'rgba(143, 214, 148, 0.16)'
  context.beginPath()
  context.moveTo(0, RUN_GROUND * scale)
  context.lineTo(w, RUN_GROUND * scale)
  context.stroke()

  for (const platform of state.value.platforms) {
    const x = platform.x * scale
    const y = platform.y * scale
    const pw = platform.w * scale
    const ph = platform.h * scale
    context.fillStyle = '#3f5847'
    context.fillRect(x, y, pw, ph)
    context.fillStyle = 'rgba(157, 211, 167, 0.22)'
    context.fillRect(x, y, pw, 2)
  }

  const player = state.value.player
  const px = player.x * scale
  const py = player.y * scale
  context.fillStyle = player.invulnerable > 0 ? 'rgba(199, 238, 196, 0.45)' : '#c8e8b9'
  context.fillRect(px + 4 * scale, py + 4 * scale, 11 * scale, 22 * scale)
  context.fillStyle = '#f2d19b'
  context.fillRect(px + 5 * scale, py, 9 * scale, 9 * scale)
  context.fillStyle = '#d7f0c5'
  context.fillRect(px + (player.dir > 0 ? 13 : -1) * scale, py + 11 * scale, 12 * scale, 3 * scale)

  for (const enemy of state.value.enemies) {
    const ex = enemy.x * scale
    const ey = enemy.y * scale
    const color = enemy.color ?? '#e08f78'
    context.fillStyle = color
    context.fillRect(ex + 3 * scale, ey + 4 * scale, Math.max(10, enemy.w - 8) * scale, (enemy.h - 6) * scale)
    context.fillStyle = '#f5c6a8'
    context.fillRect(ex + (enemy.w / 2 - 4) * scale, ey, 8 * scale, 8 * scale)
    context.fillStyle = '#6d3e32'
    context.fillRect(ex + (enemy.dir > 0 ? enemy.w - 6 : -6) * scale, ey + 10 * scale, 9 * scale, 3 * scale)
    if (enemy.boss) {
      context.strokeStyle = 'rgba(240, 160, 142, 0.65)'
      context.strokeRect(ex, ey, enemy.w * scale, enemy.h * scale)
    }
  }

  for (const pickup of state.value.pickups) {
    const x = (pickup.x + pickup.w / 2) * scale
    const y = (pickup.y + pickup.h / 2) * scale
    const color = pickup.type === 'life' ? '#8fd694' : '#e5a563'
    context.fillStyle = 'rgba(8, 19, 13, 0.85)'
    context.strokeStyle = color
    context.lineWidth = 2
    context.beginPath()
    context.arc(x, y, Math.max(6, 9 * scale), 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = color
    context.font = `700 ${Math.max(10, 12 * scale)}px ui-monospace, monospace`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(pickup.type === 'life' ? '+' : '⚡', x, y)
  }

  if (boss.value) {
    const width = boardPx * 0.34
    const x = boardPx / 2 - width / 2
    const y = 10 * scale
    context.fillStyle = 'rgba(8, 19, 13, 0.78)'
    context.fillRect(x, y, width, 8)
    context.fillStyle = '#e08f78'
    context.fillRect(x, y, width * Math.max(0, boss.value.hp / boss.value.maxHp), 8)
    context.strokeStyle = 'rgba(240, 160, 142, 0.6)'
    context.strokeRect(x, y, width, 8)
  }

  for (const bullet of state.value.bullets) {
    context.fillStyle = bullet.owner === 'player' ? '#f4d380' : '#ff9b83'
    context.beginPath()
    context.arc((bullet.x + 2.5) * scale, (bullet.y + 2.5) * scale, Math.max(2, 3.5 * scale), 0, Math.PI * 2)
    context.fill()
  }
}

function boardWidth() {
  return boardPx
}

function frame(time) {
  if (disposed) return
  if (!lastTime) lastTime = time
  const dt = Math.min(0.05, (time - lastTime) / 1000)
  lastTime = time
  if (state.value.status === 'running') {
    stepRunGun(state.value, { ...input }, dt)
    input.jump = false
    if (state.value.status === 'over' || state.value.status === 'won') finish()
  }
  draw()
  raf = requestAnimationFrame(frame)
}

function resize() {
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  if (rect.width < 10) return
  boardPx = Math.floor(Math.min(rect.width, 860, Math.max(360, (window.innerHeight - 170) * 2)))
  boardHeight = Math.floor(boardPx / 2)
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
      <section class="play-main rungun-main">
        <div class="rungun-topline">
          <span class="status-dot" :class="{ thinking: status === 'running' }"></span>
          <strong>{{ status === 'running' ? '突进中' : status === 'paused' ? '已暂停' : status === 'ready' ? '等待开始' : '本局结束' }}</strong>
          <span class="rungun-meta">得分 {{ score }} · 生命 {{ lives }} · 第 {{ level }} 关{{ powerLabel ? ' · ' + powerLabel : '' }}</span>
        </div>

        <div ref="stageRef" class="rungun-stage">
          <canvas ref="canvasRef" class="rungun-canvas" aria-label="丛林突击游戏区域"></canvas>
          <div v-if="status === 'ready'" class="rungun-overlay">
            <span class="eyebrow">RUN &amp; GUN</span>
            <h3>丛林突击</h3>
            <p>A / D 或方向键移动，W 或上键跳跃，空格射击。<br />击倒全部敌兵进入下一关，共 3 关。</p>
            <button class="btn btn-primary" type="button" @click="startGame">开始游戏</button>
          </div>
          <button v-else-if="status === 'paused'" class="rungun-overlay" type="button" @click="togglePause">
            <span class="eyebrow">PAUSED</span>
            <h3>已暂停</h3>
            <p>点击或按 P 继续</p>
          </button>
        </div>

        <div class="rungun-controls">
          <div class="rungun-move">
            <button type="button" @pointerdown.prevent="setTouch('left', true)" @pointerup="setTouch('left', false)" @pointerleave="setTouch('left', false)">←</button>
            <button type="button" @pointerdown.prevent="setTouch('right', true)" @pointerup="setTouch('right', false)" @pointerleave="setTouch('right', false)">→</button>
          </div>
          <div class="rungun-actions">
            <button type="button" @pointerdown.prevent="setTouch('jump', true)">跳跃</button>
            <button type="button" class="fire" @pointerdown.prevent="setTouch('shoot', true)" @pointerup="setTouch('shoot', false)" @pointerleave="setTouch('shoot', false)">射击</button>
            <button type="button" @click="togglePause">Ⅱ</button>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>战况</span><span>RUN</span></div>
          <div class="side-row"><span class="label">关卡</span><span class="value">第 {{ level }} 关</span></div>
          <div class="side-row"><span class="label">得分</span><span class="value">{{ score }}</span></div>
          <div class="side-row"><span class="label">击倒</span><span class="value">{{ state.kills }}</span></div>
          <div class="side-row"><span class="label">生命</span><span class="value">{{ lives }}</span></div>
          <div v-if="boss" class="side-row"><span class="label">Boss</span><span class="value">{{ boss.hp }} / {{ boss.maxHp }}</span></div>
          <div v-if="powerLabel" class="side-row"><span class="label">道具</span><span class="value">{{ powerLabel }}</span></div>
        </div>
        <div class="side-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p class="tip">左右移动、跳跃躲避子弹，空格 / 射击键开火。</p>
          <p class="tip">敌兵会从两侧出现并逼近。中弹会损失一条命，三条命耗尽结束。</p>
          <p class="tip">第二关出现重甲兵和快速兵；第三关 Boss 发射三向弹。击倒重甲/Boss 会掉落生命或速射。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="state.status === 'won' ? 'win' : 'loss'"
      :title="state.status === 'won' ? '突围成功' : '行动失败'"
      :subtitle="`共击倒 ${state.kills} 名敌人 · 到达第 ${state.level} 关`"
      :lines="resultLines"
      @restart="startGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.rungun-main { padding: 12px; }
.rungun-topline {
  display: flex; align-items: center; gap: 8px; max-width: 860px; margin: 0 auto 10px;
  color: var(--muted); font-size: calc((11px) * var(--text-scale, 1));
}
.rungun-topline strong { color: var(--text-soft); font-weight: 500; }
.rungun-meta { margin-left: auto; color: var(--faint); font-family: var(--font-mono); font-size: calc((8px) * var(--text-scale, 1)); }
.rungun-stage { position: relative; width: min(100%, 860px); margin: 0 auto; }
.rungun-canvas { display: block; width: 100%; border: 1px solid rgba(var(--line-rgb), 0.18); border-radius: 12px; background: #0b1711; touch-action: none; }
.rungun-overlay {
  position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  border: 0; border-radius: 12px; background: rgba(9, 18, 13, 0.86); color: var(--text); text-align: center; cursor: pointer;
}
.rungun-overlay h3 { margin: 0; font-family: var(--font-display); font-size: calc((22px) * var(--text-scale, 1)); font-weight: 500; }
.rungun-overlay p { margin: 0; color: var(--muted); font-size: calc((10px) * var(--text-scale, 1)); line-height: 1.8; }
.rungun-overlay .btn { margin-top: 4px; height: 36px; }
.rungun-controls { display: flex; align-items: center; justify-content: space-between; gap: 20px; max-width: 860px; margin: 12px auto 0; }
.rungun-move, .rungun-actions { display: flex; gap: 8px; }
.rungun-controls button { min-width: 52px; height: 42px; border: 1px solid rgba(143, 214, 148, 0.2); border-radius: 8px; background: rgba(255, 255, 255, 0.025); color: var(--text-soft); font-family: var(--font-mono); font-size: calc((12px) * var(--text-scale, 1)); cursor: pointer; }
.rungun-controls .fire { min-width: 64px; border-color: rgba(229, 165, 99, 0.4); color: #e5a563; background: rgba(229, 165, 99, 0.1); }
.rungun-controls button:active { background: rgba(143, 214, 148, 0.12); }
@media (max-width: 900px) { .rungun-controls { gap: 8px; } .rungun-controls button { min-width: 44px; height: 38px; } }
</style>
