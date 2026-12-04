<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import { LIGHTS_SIZE, isSolved, litCount, scrambleLights, toggleAt } from '../games/lightsout'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.lightsout.best.v1'
const lights = ref(scrambleLights())
const moves = ref(0)
const seconds = ref(0)
const running = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const best = ref(0)
let timer = null
let startedAt = 0
let resultRecorded = false

const lit = computed(() => litCount(lights.value))
const timeLabel = computed(() => {
  const minutes = Math.floor(seconds.value / 60)
  const remaining = seconds.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
})

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function startTimer() {
  stopTimer()
  startedAt = Date.now()
  timer = window.setInterval(() => {
    if (running.value) seconds.value = Math.floor((Date.now() - startedAt) / 1000)
  }, 250)
}

function stopTimer() {
  if (timer) window.clearInterval(timer)
  timer = null
}

function newGame() {
  stopTimer()
  lights.value = scrambleLights()
  moves.value = 0
  seconds.value = 0
  running.value = true
  resultRecorded = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  recordPlay('lightsout')
  startTimer()
  sfx('deal')
}

function press(index) {
  if (!running.value) return
  lights.value = toggleAt(lights.value, index)
  moves.value += 1
  sfx('flip')
  if (isSolved(lights.value)) win()
}

function win() {
  running.value = false
  stopTimer()
  if (resultRecorded) return
  resultRecorded = true
  if (!best.value || moves.value < best.value) {
    best.value = moves.value
    try {
      localStorage.setItem(BEST_KEY, String(best.value))
    } catch {
      /* noop */
    }
  }
  recordResult('lightsout', 'win')
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '全部熄灭',
    subtitle: `用了 ${moves.value} 步 · ${timeLabel.value}`,
  }
}

onMounted(() => {
  best.value = readBest()
  newGame()
})

onBeforeUnmount(stopTimer)
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="newGame">重新打乱</button>
      <button class="btn btn-sm" type="button" @click="press(Math.floor(Math.random() * 25))">随机点一盏</button>
    </template>

    <div class="play-layout">
      <section class="play-main lo-main">
        <div class="lo-status">
          <div>
            <span class="eyebrow">LIGHTS OUT</span>
            <strong>{{ lit ? `还有 ${lit} 盏灯亮着` : '灯已全部熄灭' }}</strong>
          </div>
          <span class="lo-clock">{{ timeLabel }}</span>
        </div>

        <div class="lo-board" :style="{ '--lo-size': LIGHTS_SIZE }">
          <button
            v-for="(on, index) in lights"
            :key="index"
            class="lo-cell"
            :class="{ on }"
            type="button"
            :aria-label="`第 ${Math.floor(index / LIGHTS_SIZE) + 1} 行第 ${(index % LIGHTS_SIZE) + 1} 列，${on ? '亮' : '灭'}`"
            :aria-pressed="on"
            @click="press(index)"
          >
            <span class="lo-glow"></span>
            <span class="lo-core"></span>
          </button>
        </div>

        <div class="lo-hint">点击一盏灯会翻转它和上下左右四格。</div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>局面</span><span>STATE</span></div>
          <div class="side-row"><span class="label">步数</span><span class="value">{{ moves }}</span></div>
          <div class="side-row"><span class="label">亮灯</span><span class="value">{{ lit }} / 25</span></div>
          <div class="side-row"><span class="label">用时</span><span class="value">{{ timeLabel }}</span></div>
          <div class="side-row"><span class="label">最佳步数</span><span class="value">{{ best || '—' }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>每按下一格，它和上下左右四格会一起翻转。先想清楚顺序，再把所有灯熄灭。</p>
          <p>每一局都从全灭状态随机翻转生成，保证一定有解。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '步数', value: String(moves) },
        { label: '用时', value: timeLabel },
        { label: '最佳', value: best ? String(best) : '—' },
      ]"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.lo-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-height: 520px;
}

.lo-status {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  width: min(100%, 440px);
}

.lo-status > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lo-status strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((21px) * var(--text-scale, 1));
  font-weight: 500;
}

.lo-clock {
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((13px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.lo-board {
  display: grid;
  grid-template-columns: repeat(var(--lo-size), minmax(0, 1fr));
  gap: 6px;
  width: min(100%, 440px);
  padding: 12px;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: 18px;
  background:
    radial-gradient(300px 240px at 50% 45%, rgba(var(--accent-rgb), 0.06), transparent 72%),
    rgba(5, 12, 8, 0.36);
}

.lo-cell {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  padding: 0;
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: 10px;
  background: rgba(var(--accent-rgb), 0.025);
  cursor: pointer;
  transition: transform 0.16s, border-color 0.2s, background 0.2s;
}

.lo-cell:hover {
  border-color: rgba(var(--accent-rgb), 0.4);
  background: rgba(var(--accent-rgb), 0.08);
}

.lo-cell:active {
  transform: scale(0.92);
}

.lo-core {
  width: 42%;
  height: 42%;
  border-radius: 50%;
  background: var(--faint);
  opacity: 0.28;
  transition: background 0.2s, opacity 0.2s, box-shadow 0.2s;
}

.lo-glow {
  position: absolute;
  width: 70%;
  height: 70%;
  border-radius: 50%;
  opacity: 0;
  background: radial-gradient(circle, rgba(var(--gold-rgb), 0.5), transparent 68%);
  transition: opacity 0.25s;
}

.lo-cell.on {
  border-color: rgba(var(--gold-rgb), 0.4);
  background: rgba(var(--gold-rgb), 0.09);
}

.lo-cell.on .lo-core {
  background: var(--gold);
  opacity: 1;
  box-shadow: 0 0 22px rgba(var(--gold-rgb), 0.6);
}

.lo-cell.on .lo-glow {
  opacity: 1;
}

.lo-hint {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  text-align: center;
}

@media (max-width: 600px) {
  .lo-main {
    min-height: 0;
    gap: 13px;
  }

  .lo-board {
    gap: 5px;
    padding: 8px;
    border-radius: 13px;
  }

  .lo-cell {
    border-radius: 7px;
  }

  .lo-status strong {
    font-size: calc((18px) * var(--text-scale, 1));
  }
}
</style>
