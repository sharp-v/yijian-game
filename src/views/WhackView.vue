<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'
import { useAutoPause } from '../lib/auto-pause'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.whack.best.v1'
const ROUND_SECONDS = 45
const holes = Array.from({ length: 9 }, (_, index) => index)
const activeHole = ref(-1)
const score = ref(0)
const best = ref(0)
const timeLeft = ref(ROUND_SECONDS)
const running = ref(false)
const paused = ref(false)
const combo = ref(0)
const maxCombo = ref(0)
const hits = ref(0)
const misses = ref(0)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })

let clockTimer = null
let moleTimer = null
let hideTimer = null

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

function clearTimers() {
  if (clockTimer) window.clearInterval(clockTimer)
  if (moleTimer) window.clearTimeout(moleTimer)
  if (hideTimer) window.clearTimeout(hideTimer)
  clockTimer = null
  moleTimer = null
  hideTimer = null
}

function scheduleMole() {
  if (!running.value || paused.value) return
  if (moleTimer) window.clearTimeout(moleTimer)
  const delay = Math.max(300, 820 - hits.value * 12)
  moleTimer = window.setTimeout(() => {
    if (!running.value || paused.value) return
    activeHole.value = Math.floor(Math.random() * holes.length)
    const visible = Math.max(420, 920 - hits.value * 14)
    hideTimer = window.setTimeout(() => {
      if (!running.value || paused.value) return
      if (!paused.value) {
        combo.value = 0
        if (activeHole.value >= 0) misses.value += 1
      }
      activeHole.value = -1
      scheduleMole()
    }, visible)
  }, delay)
}

function start() {
  clearTimers()
  score.value = 0
  timeLeft.value = ROUND_SECONDS
  combo.value = 0
  maxCombo.value = 0
  hits.value = 0
  misses.value = 0
  activeHole.value = -1
  running.value = true
  paused.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  recordPlay('whack')
  clockTimer = window.setInterval(() => {
    if (!running.value || paused.value) return
    timeLeft.value -= 1
    if (timeLeft.value <= 0) finish()
  }, 1000)
  scheduleMole()
}

function finish() {
  if (!running.value) return
  running.value = false
  clearTimers()
  activeHole.value = -1
  saveBest()
  recordResult('whack', score.value > 0 ? 'win' : 'loss')
  sfx(score.value >= 120 ? 'win' : 'tick')
  result.value = {
    show: true,
    tone: score.value >= 120 ? 'win' : 'loss',
    title: score.value >= 120 ? '敲得漂亮' : '时间到',
    subtitle: `命中 ${hits.value} 次 · 最高连击 ${maxCombo.value}`,
  }
}

function hit(index) {
  if (!running.value || paused.value) return
  if (index !== activeHole.value) {
    combo.value = 0
    misses.value += 1
    sfx('error')
    return
  }
  combo.value += 1
  maxCombo.value = Math.max(maxCombo.value, combo.value)
  hits.value += 1
  score.value += 10 + Math.min(combo.value, 10) * 2
  activeHole.value = -1
  if (hideTimer) window.clearTimeout(hideTimer)
  sfx('capture')
  scheduleMole()
}

function togglePause() {
  if (!running.value) return
  paused.value = !paused.value
  if (paused.value) {
    if (hideTimer) window.clearTimeout(hideTimer)
    if (moleTimer) window.clearTimeout(moleTimer)
  } else {
    scheduleMole()
  }
}

useAutoPause(
  () => running.value && !paused.value,
  togglePause,
)

onMounted(() => {
  best.value = readBest()
})

onBeforeUnmount(() => {
  clearTimers()
  saveBest()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="togglePause">{{ paused ? '继续' : '暂停' }}</button>
      <button class="btn btn-sm" type="button" @click="start">重新开始</button>
    </template>

    <div class="play-layout">
      <section class="play-main whack-main">
        <div class="whack-stage">
          <div class="whack-head">
            <div class="whack-clock">
              <span class="eyebrow">TIME</span>
              <strong>{{ timeLeft }}</strong>
              <span>秒</span>
            </div>
            <div class="whack-score">
              <span class="eyebrow">SCORE</span>
              <strong>{{ score }}</strong>
              <em>最高 {{ best }}</em>
            </div>
            <div class="whack-combo" :class="{ hot: combo >= 3 }">
              <span class="eyebrow">COMBO</span>
              <strong>×{{ combo }}</strong>
            </div>
          </div>

          <div class="whack-grid">
            <button
              v-for="hole in holes"
              :key="hole"
              type="button"
              class="whack-hole"
              :class="{ active: activeHole === hole }"
              @click="hit(hole)"
            >
              <span class="dirt"></span>
              <span class="mole">
                <i class="ear left"></i>
                <i class="ear right"></i>
                <i class="face"></i>
                <i class="eye left"></i>
                <i class="eye right"></i>
                <i class="nose"></i>
              </span>
            </button>
          </div>

          <div v-if="!running" class="whack-overlay">
            <span class="eyebrow">WHACK-A-MOLE</span>
            <strong>{{ timeLeft === ROUND_SECONDS ? '敲下去，别客气' : '时间到' }}</strong>
            <p>45 秒内敲中越多的地鼠，分数越高。连击会加分。</p>
            <button class="btn btn-primary" type="button" @click="start">{{ timeLeft === ROUND_SECONDS ? '开始' : '再来一局' }}</button>
          </div>
          <div v-else-if="paused" class="whack-overlay">
            <span class="eyebrow">PAUSED</span>
            <strong>已暂停</strong>
            <button class="btn btn-primary" type="button" @click="togglePause">继续</button>
          </div>
        </div>

        <div class="whack-foot">
          <div class="whack-hints">
            <span>点击冒头的地鼠</span>
            <span>连击越高，单次得分越高</span>
          </div>
          <div class="whack-misses">漏掉 {{ misses }} 次 · 命中 {{ hits }} 次</div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>打地鼠</span><span>WHACK</span></div>
          <div class="side-row"><span class="label">得分</span><span class="value">{{ score }}</span></div>
          <div class="side-row"><span class="label">最高分</span><span class="value">{{ best }}</span></div>
          <div class="side-row"><span class="label">命中</span><span class="value">{{ hits }}</span></div>
          <div class="side-row"><span class="label">连击</span><span class="value">×{{ combo }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>地鼠会随机从洞里冒出来，在它缩回去之前点中它。点空会断连击。</p>
          <p>连续命中会提高单次得分，最高连击 ×10。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '得分', value: String(score) },
        { label: '命中', value: String(hits) },
        { label: '最高连击', value: `×${maxCombo}` },
      ]"
      @restart="start"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.whack-main {
  padding: 16px;
}

.whack-stage {
  position: relative;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(420px 300px at 50% 0%, rgba(226, 185, 111, 0.15), transparent 70%),
    linear-gradient(155deg, #1c3226, #0d1a13);
  box-shadow: var(--shadow-lg);
}

.whack-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 15px;
}

.whack-clock,
.whack-score,
.whack-combo {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.whack-head .eyebrow {
  margin-right: 2px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.whack-clock strong,
.whack-score strong,
.whack-combo strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((24px) * var(--text-scale, 1));
  font-weight: 400;
}

.whack-clock span,
.whack-score em {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.whack-combo.hot strong {
  color: #e2b96f;
}

.whack-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  max-width: 480px;
  margin: 0 auto;
}

.whack-hole {
  position: relative;
  aspect-ratio: 1.15;
  border: 0;
  border-radius: 50% 50% 42% 42%;
  background:
    radial-gradient(ellipse at 50% 75%, #0b1710 0 42%, transparent 44%),
    linear-gradient(155deg, #2c4d38, #1a3024);
  box-shadow: inset 0 9px 18px rgba(0, 0, 0, 0.35);
  cursor: pointer;
  overflow: hidden;
}

.dirt {
  position: absolute;
  right: 12%;
  bottom: 8%;
  left: 12%;
  height: 30%;
  border-radius: 50%;
  background: #0b1710;
  box-shadow: inset 0 6px 12px rgba(0, 0, 0, 0.55);
}

.mole {
  position: absolute;
  bottom: 18%;
  left: 50%;
  width: 48%;
  height: 54%;
  transform: translate(-50%, 120%);
  border-radius: 45% 45% 38% 38%;
  background: linear-gradient(155deg, #c39161, #8f5e3a);
  opacity: 0;
  transition: transform 0.18s ease-out, opacity 0.12s;
}

.whack-hole.active .mole {
  transform: translate(-50%, 0);
  opacity: 1;
}

.mole .ear {
  position: absolute;
  top: -7%;
  width: 25%;
  height: 25%;
  border-radius: 50%;
  background: #8f5e3a;
}

.mole .ear.left { left: 8%; }
.mole .ear.right { right: 8%; }

.mole .face {
  position: absolute;
  inset: 10% 8% 0;
  border-radius: 48% 48% 40% 40%;
  background: #c39161;
}

.mole .eye {
  position: absolute;
  top: 38%;
  width: 7%;
  height: 7%;
  border-radius: 50%;
  background: #24170e;
}

.mole .eye.left { left: 33%; }
.mole .eye.right { right: 33%; }

.mole .nose {
  position: absolute;
  top: 49%;
  left: 50%;
  width: 12%;
  height: 8%;
  transform: translateX(-50%);
  border-radius: 50%;
  background: #5e3822;
}

.whack-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 18px;
  background: rgba(6, 14, 9, 0.72);
  color: var(--text);
  text-align: center;
  backdrop-filter: blur(2px);
}

.whack-overlay .eyebrow {
  color: #e2b96f;
  font-size: calc((8px) * var(--text-scale, 1));
}

.whack-overlay strong {
  font-family: var(--font-display);
  font-size: calc((28px) * var(--text-scale, 1));
  font-weight: 500;
}

.whack-overlay p {
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.whack-overlay .btn {
  margin-top: 5px;
}

.whack-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 4px 0;
}

.whack-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.whack-misses {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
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
  .whack-main {
    padding: 8px;
  }

  .whack-stage {
    padding: 12px;
  }

  .whack-grid {
    gap: 7px;
  }

  .whack-head strong {
    font-size: calc((19px) * var(--text-scale, 1));
  }

  .whack-foot {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
