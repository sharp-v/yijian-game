<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const SYMBOLS = ['月', '日', '星', '云', '山', '水', '风', '花', '雪', '竹']
const LEVELS = [
  { id: 'easy', label: '轻松', pairs: 6, cols: 4 },
  { id: 'normal', label: '标准', pairs: 8, cols: 4 },
  { id: 'hard', label: '挑战', pairs: 10, cols: 5 },
]
const BEST_PREFIX = 'yijian.memory.best.'

const level = ref('normal')
const cards = ref([])
const flipped = ref([])
const moves = ref(0)
const misses = ref(0)
const elapsed = ref(0)
const locked = ref(false)
const started = ref(false)
const resultRecorded = ref(false)
const result = ref({ show: false })
const bestMoves = ref(null)

let startedAt = 0
let tickTimer = null
let flipTimer = null
let roundId = 0
let disposed = false

const currentLevel = computed(() => LEVELS.find((item) => item.id === level.value) ?? LEVELS[1])
const matchedCount = computed(() => cards.value.filter((card) => card.matched).length / 2)
const totalPairs = computed(() => currentLevel.value.pairs)
const timeLabel = computed(() => {
  const minutes = Math.floor(elapsed.value / 60)
  const seconds = elapsed.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})
const accuracy = computed(() => {
  if (!moves.value) return 100
  return Math.round((matchedCount.value / moves.value) * 100)
})
const resultLines = computed(() => [
  { label: '完成步数', value: `${moves.value} 步` },
  { label: '用时', value: timeLabel.value },
  { label: '难度', value: `${currentLevel.value.label} · ${totalPairs.value} 对` },
])

function shuffled(list) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function loadBest() {
  const stored = Number(localStorage.getItem(`${BEST_PREFIX}${level.value}`) || 0)
  bestMoves.value = stored > 0 ? stored : null
}

function newGame() {
  roundId += 1
  if (flipTimer) clearTimeout(flipTimer)
  if (tickTimer) clearInterval(tickTimer)
  tickTimer = null
  flipTimer = null
  const chosen = SYMBOLS.slice(0, currentLevel.value.pairs)
  const deck = chosen.flatMap((symbol, index) => [
    { id: `${index}-a`, symbol, matched: false, flipped: false },
    { id: `${index}-b`, symbol, matched: false, flipped: false },
  ])
  cards.value = shuffled(deck)
  flipped.value = []
  moves.value = 0
  misses.value = 0
  elapsed.value = 0
  locked.value = false
  started.value = false
  resultRecorded.value = false
  result.value = { show: false }
  loadBest()
  sfx('click')
}

function beginTimer() {
  if (started.value) return
  started.value = true
  startedAt = Date.now()
  recordPlay('memory')
  tickTimer = setInterval(() => {
    elapsed.value = Math.floor((Date.now() - startedAt) / 1000)
  }, 250)
}

function flipCard(index) {
  if (locked.value || result.value.show) return
  const card = cards.value[index]
  if (!card || card.matched || card.flipped) return
  card.flipped = true
  flipped.value = [...flipped.value, index]
  beginTimer()
  sfx('flip')

  if (flipped.value.length < 2) return
  const [firstIndex, secondIndex] = flipped.value
  const first = cards.value[firstIndex]
  const second = cards.value[secondIndex]
  moves.value += 1
  locked.value = true
  const currentRound = roundId

  if (first.symbol === second.symbol) {
    flipTimer = setTimeout(() => {
      if (disposed || currentRound !== roundId) return
      first.matched = true
      second.matched = true
      flipped.value = []
      locked.value = false
      sfx('place')
      if (cards.value.every((item) => item.matched)) finishGame()
    }, 380)
  } else {
    misses.value += 1
    flipTimer = setTimeout(() => {
      if (disposed || currentRound !== roundId) return
      first.flipped = false
      second.flipped = false
      flipped.value = []
      locked.value = false
    }, 760)
  }
}

function finishGame() {
  if (tickTimer) clearInterval(tickTimer)
  tickTimer = null
  if (!resultRecorded.value) {
    resultRecorded.value = true
    recordResult('memory', 'win')
  }
  const key = `${BEST_PREFIX}${level.value}`
  if (!bestMoves.value || moves.value < bestMoves.value) {
    bestMoves.value = moves.value
    localStorage.setItem(key, String(moves.value))
  }
  sfx('win')
  result.value = { show: true }
}

function setLevel(id) {
  if (level.value === id) return
  level.value = id
  newGame()
}

onMounted(() => {
  newGame()
})

onBeforeUnmount(() => {
  disposed = true
  if (flipTimer) clearTimeout(flipTimer)
  if (tickTimer) clearInterval(tickTimer)
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="newGame">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M14.5 6A6 6 0 1 0 15 10M14.5 3v3.2h-3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        重新开局
      </button>
    </template>

    <div class="play-layout">
      <section class="play-main">
        <div class="memory-topline">
          <div class="memory-stats">
            <div class="mstat"><span>步数</span><strong>{{ moves }}</strong></div>
            <div class="mstat"><span>配对</span><strong>{{ matchedCount }}/{{ totalPairs }}</strong></div>
            <div class="mstat"><span>用时</span><strong>{{ timeLabel }}</strong></div>
          </div>
          <div class="difficulty-pills">
            <button
              v-for="item in LEVELS"
              :key="item.id"
              type="button"
              :class="{ active: level === item.id }"
              @click="setLevel(item.id)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="memory-board" :style="{ '--cols': currentLevel.cols }">
          <button
            v-for="(card, index) in cards"
            :key="card.id"
            type="button"
            class="memory-card"
            :class="{ flipped: card.flipped || card.matched, matched: card.matched }"
            :aria-label="card.flipped || card.matched ? card.symbol : '未翻开的卡片'"
            @click="flipCard(index)"
          >
            <span class="memory-inner">
              <span class="memory-back">
                <span class="back-ring"></span>
                <span class="back-mark">记</span>
              </span>
              <span class="memory-front">
                <span class="front-corner">忆</span>
                <strong>{{ card.symbol }}</strong>
                <span class="front-line"></span>
              </span>
            </span>
          </button>
        </div>

        <div class="memory-foot">
          <span>翻开两张相同的卡片</span>
          <span>{{ misses }} 次未配对 · 准确率 {{ accuracy }}%</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>本局</span><span>PAIRS</span></div>
          <div class="side-row"><span class="label">难度</span><span class="value">{{ currentLevel.label }} · {{ totalPairs }} 对</span></div>
          <div class="side-row"><span class="label">步数</span><span class="value">{{ moves }}</span></div>
          <div class="side-row"><span class="label">失误</span><span class="value">{{ misses }}</span></div>
          <div class="side-row"><span class="label">最佳步数</span><span class="value">{{ bestMoves ?? '—' }}</span></div>
          <div class="side-actions">
            <button class="btn btn-sm primary-soft" type="button" @click="newGame">重新洗牌</button>
          </div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>记住它们</span><span>MEMORY</span></div>
          <p class="tip">先翻开的两张牌会停留片刻，记住它们的位置，再用下一次翻牌把相同的图案配成一对。</p>
          <p class="tip">步数越少、用时越短，成绩越好。别被相似的图案骗到。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      tone="win"
      title="全部配对"
      :subtitle="`${currentLevel.label}难度完成，用了 ${moves} 步。`"
      :lines="resultLines"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.memory-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: 620px;
  margin: 0 auto 15px;
}

.memory-stats {
  display: flex;
  align-items: center;
  gap: 0;
}

.mstat {
  display: flex;
  flex-direction: column;
  min-width: 70px;
  padding: 0 15px;
  border-left: 1px solid var(--line);
}

.mstat:first-child {
  padding-left: 0;
  border-left: 0;
}

.mstat span {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.mstat strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((18px) * var(--text-scale, 1));
  font-weight: 400;
  line-height: 1.3;
}

.difficulty-pills {
  display: flex;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.018);
}

.difficulty-pills button {
  height: 25px;
  padding: 0 10px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.difficulty-pills button:hover {
  color: var(--text-soft);
}

.difficulty-pills button.active {
  background: rgba(182, 164, 224, 0.13);
  color: #cfc2ef;
}

.memory-board {
  display: grid;
  grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr));
  gap: clamp(7px, 1.4vw, 12px);
  width: min(100%, 620px);
  margin: 0 auto;
}

.memory-card {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 5;
  padding: 0;
  border: 0;
  background: transparent;
  perspective: 700px;
  cursor: pointer;
  font-family: inherit;
  -webkit-tap-highlight-color: transparent;
}

.memory-inner {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transition: transform 0.42s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.memory-card.flipped .memory-inner {
  transform: rotateY(180deg);
}

.memory-back,
.memory-front {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: clamp(7px, 1.2vw, 11px);
  backface-visibility: hidden;
}

.memory-back {
  border: 1px solid rgba(182, 164, 224, 0.22);
  background:
    repeating-linear-gradient(45deg, rgba(182, 164, 224, 0.07) 0 2px, transparent 2px 8px),
    repeating-linear-gradient(-45deg, rgba(182, 164, 224, 0.05) 0 2px, transparent 2px 8px),
    linear-gradient(145deg, #2b2a3d, #1a1b26);
  box-shadow:
    0 7px 16px rgba(0, 0, 0, 0.28),
    inset 0 0 0 1px rgba(255, 255, 255, 0.04);
}

.back-ring {
  position: absolute;
  inset: 9%;
  border: 1px solid rgba(182, 164, 224, 0.2);
  border-radius: 50%;
}

.back-mark {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 42%;
  aspect-ratio: 1;
  border: 1px solid rgba(182, 164, 224, 0.28);
  border-radius: 50%;
  color: rgba(201, 188, 231, 0.7);
  font-family: var(--font-display);
  font-size: calc((clamp(17px, 3.3vw, 27px)) * var(--text-scale, 1));
}

.memory-front {
  transform: rotateY(180deg);
  border: 1px solid rgba(101, 82, 52, 0.25);
  background:
    radial-gradient(80% 60% at 25% 15%, rgba(255, 255, 255, 0.5), transparent 55%),
    linear-gradient(150deg, #eee3cf, #dfcfb3);
  box-shadow:
    0 8px 18px rgba(0, 0, 0, 0.3),
    inset 0 0 0 1px rgba(255, 255, 255, 0.4);
}

.memory-front strong {
  color: #5c4c35;
  font-family: var(--font-display);
  font-size: calc((clamp(28px, 5.4vw, 48px)) * var(--text-scale, 1));
  font-weight: 500;
  line-height: 1;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.5);
}

.front-corner {
  position: absolute;
  top: 8%;
  left: 9%;
  color: rgba(103, 79, 46, 0.35);
  font-family: var(--font-display);
  font-size: calc((9px) * var(--text-scale, 1));
}

.front-line {
  position: absolute;
  bottom: 13%;
  left: 50%;
  width: 22%;
  height: 1px;
  transform: translateX(-50%);
  background: rgba(103, 79, 46, 0.25);
}

.memory-card.matched .memory-front {
  border-color: rgba(var(--accent-rgb), 0.5);
  box-shadow:
    0 0 22px rgba(var(--accent-rgb), 0.18),
    0 8px 18px rgba(0, 0, 0, 0.3),
    inset 0 0 0 1px rgba(255, 255, 255, 0.4);
}

.memory-card.matched .memory-front strong {
  color: #397c5d;
}

.memory-card:not(.flipped):hover .memory-back {
  border-color: rgba(182, 164, 224, 0.45);
  transform: translateY(-2px);
  transition: 0.2s;
}

.memory-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 620px;
  margin: 14px auto 0;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.primary-soft {
  border-color: rgba(182, 164, 224, 0.3);
  background: rgba(182, 164, 224, 0.07);
  color: #cbbcEB;
}

.primary-soft:hover {
  background: rgba(182, 164, 224, 0.13);
}

.side-actions {
  margin-top: 13px;
}

.side-actions .btn {
  width: 100%;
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
  .memory-topline {
    align-items: flex-start;
    flex-direction: column;
    gap: 12px;
  }

  .mstat {
    padding: 0 11px;
  }

  .memory-board {
    --cols: 4 !important;
  }

  .memory-foot span:last-child {
    display: none;
  }
}
</style>
