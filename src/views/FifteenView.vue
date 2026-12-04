<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  PUZZLE_SIZE,
  blankIndex,
  formatPuzzleTime,
  isSolved,
  movableIndexes,
  moveTile,
  puzzleProgress,
  shufflePuzzle,
  solvedPuzzle,
} from '../games/fifteen'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.fifteen.best.v1'
const tiles = ref(solvedPuzzle())
const moves = ref(0)
const seconds = ref(0)
const running = ref(false)
const paused = ref(false)
const won = ref(false)
const best = ref(0)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const startedAt = ref(0)
let tickTimer = null
let pausedAt = 0
let pauseOffset = 0

const blank = computed(() => blankIndex(tiles.value))
const movable = computed(() => new Set(movableIndexes(tiles.value)))
const progress = computed(() => Math.round(puzzleProgress(tiles.value) * 100))
const timeLabel = computed(() => formatPuzzleTime(seconds.value))
const ordered = computed(() => tiles.value.every((tile, index) => tile === 0 || tile === index + 1))

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function saveBest() {
  try {
    if (!best.value || moves.value < best.value) {
      best.value = moves.value
      localStorage.setItem(BEST_KEY, String(best.value))
    }
  } catch {
    /* noop */
  }
}

function startTimer() {
  stopTimer()
  startedAt.value = Date.now()
  tickTimer = window.setInterval(() => {
    if (!running.value || paused.value) return
    seconds.value = Math.floor((Date.now() - startedAt.value - pauseOffset) / 1000)
  }, 250)
}

function stopTimer() {
  if (tickTimer) window.clearInterval(tickTimer)
  tickTimer = null
}

function start() {
  tiles.value = shufflePuzzle()
  moves.value = 0
  seconds.value = 0
  paused.value = false
  won.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  pauseOffset = 0
  running.value = true
  recordPlay('fifteen')
  startTimer()
  sfx('deal')
}

function restart() {
  start()
}

function togglePause() {
  if (won.value) return
  if (!paused.value) {
    paused.value = true
    pausedAt = Date.now()
  } else {
    pauseOffset += Date.now() - pausedAt
    paused.value = false
  }
}

function move(index) {
  if (!running.value || paused.value || won.value) return
  const next = moveTile(tiles.value, index)
  if (!next) return
  tiles.value = next
  moves.value += 1
  sfx('flip')
  if (isSolved(tiles.value)) {
    win()
  }
}

function win() {
  running.value = false
  won.value = true
  stopTimer()
  saveBest()
  recordResult('fifteen', 'win')
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '拼图完成',
    subtitle: `用了 ${moves.value} 步 · ${timeLabel.value}`,
  }
}

function onKey(event) {
  if (event.key === 'p' || event.key === 'P') {
    event.preventDefault()
    togglePause()
    return
  }
  const blankPos = blank.value
  const row = Math.floor(blankPos / PUZZLE_SIZE)
  const col = blankPos % PUZZLE_SIZE
  let target = -1
  if (event.key === 'ArrowUp') target = row < PUZZLE_SIZE - 1 ? blankPos + PUZZLE_SIZE : -1
  else if (event.key === 'ArrowDown') target = row > 0 ? blankPos - PUZZLE_SIZE : -1
  else if (event.key === 'ArrowLeft') target = col < PUZZLE_SIZE - 1 ? blankPos + 1 : -1
  else if (event.key === 'ArrowRight') target = col > 0 ? blankPos - 1 : -1
  if (target >= 0) {
    event.preventDefault()
    move(target)
  }
}

onMounted(() => {
  best.value = readBest()
  start()
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  stopTimer()
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="togglePause">{{ paused ? '继续' : '暂停' }}</button>
      <button class="btn btn-sm" type="button" @click="restart">重新打乱</button>
    </template>

    <div class="play-layout">
      <section class="play-main fifteen-main">
        <div class="fifteen-stage">
          <div class="fifteen-board" :class="{ paused }">
            <button
              v-for="(tile, index) in tiles"
              :key="tile"
              type="button"
              class="fifteen-tile"
              :class="{
                blank: tile === 0,
                movable: movable.has(index),
                correct: tile !== 0 && tile === index + 1,
              }"
              :disabled="tile === 0 || !movable.has(index)"
              @click="move(index)"
            >
              <span v-if="tile !== 0">{{ tile }}</span>
            </button>
          </div>

          <div v-if="paused" class="fifteen-pause">
            <span class="eyebrow">PAUSED</span>
            <strong>已暂停</strong>
            <button class="btn btn-sm" type="button" @click="togglePause">继续</button>
          </div>
        </div>

        <div class="fifteen-progress">
          <span class="progress-label">复原进度 {{ progress }}%</span>
          <div class="progress-track"><i :style="{ width: `${progress}%` }"></i></div>
          <span class="progress-note">{{ ordered ? '已经排好了' : '把 1–15 按顺序排好' }}</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>数字华容道</span><span>15 PUZZLE</span></div>
          <div class="side-row"><span class="label">步数</span><span class="value">{{ moves }}</span></div>
          <div class="side-row"><span class="label">用时</span><span class="value">{{ timeLabel }}</span></div>
          <div class="side-row"><span class="label">最佳步数</span><span class="value">{{ best || '—' }}</span></div>
          <div class="side-row"><span class="label">完成度</span><span class="value">{{ progress }}%</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>点击空格旁边的数字，或使用方向键，把它滑进空格。把 1 到 15 按顺序排好即可完成。</p>
          <p>每一局都从已解状态打乱，保证一定有解。</p>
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
      @restart="restart"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.fifteen-main {
  padding: 18px;
}

.fifteen-stage {
  position: relative;
  max-width: 620px;
  margin: 0 auto;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(420px 300px at 50% 0%, rgba(182, 164, 224, 0.16), transparent 70%),
    linear-gradient(155deg, #16271f, #0c1712);
  box-shadow: var(--shadow-lg);
}

.fifteen-board {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  max-width: 420px;
  margin: 0 auto;
}

.fifteen-board.paused {
  filter: blur(2px);
  pointer-events: none;
}

.fifteen-tile {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: 1px solid rgba(var(--line-rgb), 0.12);
  border-radius: 9px;
  background:
    radial-gradient(circle at 32% 24%, rgba(255, 255, 255, 0.06), transparent 48%),
    linear-gradient(155deg, #274438, #162b21);
  color: #e8e0cd;
  font-family: var(--font-display);
  font-size: calc((clamp(22px, 4vw, 34px)) * var(--text-scale, 1));
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
  transition: 0.18s;
}

.fifteen-tile span {
  opacity: 0.9;
}

.fifteen-tile:not(.blank):not(:disabled):hover {
  border-color: rgba(var(--accent-rgb), 0.35);
  transform: translateY(-2px);
}

.fifteen-tile.movable {
  border-color: rgba(var(--accent-rgb), 0.22);
  background:
    radial-gradient(circle at 32% 24%, rgba(255, 255, 255, 0.08), transparent 48%),
    linear-gradient(155deg, #2d5140, #193127);
}

.fifteen-tile.correct {
  color: #b8d68f;
}

.fifteen-tile.blank {
  border-color: transparent;
  background: rgba(5, 14, 9, 0.32);
  box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.2);
  cursor: default;
}

.fifteen-pause {
  position: absolute;
  inset: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 12px;
  background: rgba(5, 13, 9, 0.6);
  color: var(--text);
  backdrop-filter: blur(2px);
}

.fifteen-pause .eyebrow {
  color: #b6a4e0;
  font-size: calc((8px) * var(--text-scale, 1));
}

.fifteen-pause strong {
  font-family: var(--font-display);
  font-size: calc((25px) * var(--text-scale, 1));
  font-weight: 500;
}

.fifteen-progress {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 420px;
  margin: 18px auto 0;
}

.progress-label {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
}

.progress-track {
  flex: 1;
  height: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(var(--line-rgb), 0.08);
}

.progress-track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--jade), #b8d68f);
  transition: width 0.25s;
}

.progress-note {
  flex: 0 0 auto;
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
  .fifteen-main {
    padding: 8px;
  }

  .fifteen-stage {
    padding: 12px;
  }

  .fifteen-pause {
    inset: 12px;
  }

  .fifteen-board {
    gap: 5px;
  }

  .fifteen-progress {
    flex-wrap: wrap;
    gap: 6px;
  }

  .progress-note {
    width: 100%;
  }
}
</style>
