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

const LEVELS = [
  { id: 'easy', label: '初级', rows: 9, cols: 9, mines: 10 },
  { id: 'normal', label: '中级', rows: 12, cols: 12, mines: 24 },
  { id: 'hard', label: '高级', rows: 16, cols: 16, mines: 42 },
]
const BEST_PREFIX = 'yijian.minesweeper.best.'

const level = ref('easy')
const board = ref([])
const status = ref('ready')
const flags = ref(0)
const elapsed = ref(0)
const flagMode = ref(false)
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const bestTime = ref(null)

let timer = null
let resultTimer = null
let disposed = false

const currentLevel = computed(() => LEVELS.find((item) => item.id === level.value) ?? LEVELS[0])
const remaining = computed(() => currentLevel.value.mines - flags.value)
const totalSafe = computed(() => currentLevel.value.rows * currentLevel.value.cols - currentLevel.value.mines)
const revealedSafe = computed(() =>
  board.value.flat().filter((cell) => cell.revealed && !cell.mine).length,
)
const timeLabel = computed(() => {
  const minutes = Math.floor(elapsed.value / 60)
  const seconds = elapsed.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})
const statusText = computed(() => {
  if (status.value === 'won') return '清扫完成'
  if (status.value === 'lost') return '踩到雷了'
  if (status.value === 'playing') return flagMode.value ? '插旗模式' : '进行中'
  return '等待第一下'
})
const resultLines = computed(() => [
  { label: '用时', value: timeLabel.value },
  { label: '难度', value: `${currentLevel.value.label} · ${currentLevel.value.rows}×${currentLevel.value.cols}` },
  { label: '地雷', value: `${currentLevel.value.mines} 颗` },
])

function loadBest() {
  const stored = Number(localStorage.getItem(`${BEST_PREFIX}${level.value}`) || 0)
  bestTime.value = stored > 0 ? stored : null
}

function newGame() {
  if (timer) clearInterval(timer)
  if (resultTimer) clearTimeout(resultTimer)
  timer = null
  resultTimer = null
  const { rows, cols } = currentLevel.value
  board.value = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      mine: false,
      adjacent: 0,
      revealed: false,
      flagged: false,
      wrong: false,
    })),
  )
  status.value = 'ready'
  flags.value = 0
  elapsed.value = 0
  flagMode.value = false
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  loadBest()
  sfx('click')
}

function startTimer() {
  if (timer) return
  timer = setInterval(() => {
    elapsed.value += 1
  }, 1000)
}

function neighborsOf(row, col) {
  const list = []
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue
      const cell = board.value[row + dr]?.[col + dc]
      if (cell) list.push(cell)
    }
  }
  return list
}

function seedMines(safeRow, safeCol) {
  const { rows, cols, mines } = currentLevel.value
  const safe = new Set([`${safeRow},${safeCol}`])
  for (const cell of neighborsOf(safeRow, safeCol)) safe.add(`${cell.row},${cell.col}`)
  const candidates = []
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!safe.has(`${row},${col}`)) candidates.push({ row, col })
    }
  }
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
  }
  for (const point of candidates.slice(0, mines)) {
    board.value[point.row][point.col].mine = true
  }
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cell = board.value[row][col]
      if (cell.mine) continue
      cell.adjacent = neighborsOf(row, col).filter((item) => item.mine).length
    }
  }
}

function beginIfNeeded(row, col) {
  if (status.value === 'ready') {
    seedMines(row, col)
    status.value = 'playing'
    recordPlay('minesweeper')
    startTimer()
  }
}

function reveal(row, col) {
  if (status.value === 'won' || status.value === 'lost') return
  const cell = board.value[row]?.[col]
  if (!cell || cell.flagged || cell.revealed) return

  if (status.value === 'ready') beginIfNeeded(row, col)
  if (cell.mine) {
    cell.revealed = true
    lose(cell)
    return
  }

  const stack = [cell]
  while (stack.length) {
    const current = stack.pop()
    if (current.revealed || current.flagged || current.mine) continue
    current.revealed = true
    if (current.adjacent === 0) {
      for (const neighbor of neighborsOf(current.row, current.col)) {
        if (!neighbor.revealed && !neighbor.flagged && !neighbor.mine) stack.push(neighbor)
      }
    }
  }
  sfx('click')
  checkWin()
}

function toggleFlag(row, col) {
  if (status.value === 'won' || status.value === 'lost') return
  const cell = board.value[row]?.[col]
  if (!cell || cell.revealed) return
  cell.flagged = !cell.flagged
  flags.value += cell.flagged ? 1 : -1
  sfx('tick')
}

function checkWin() {
  if (revealedSafe.value !== totalSafe.value) return
  status.value = 'won'
  if (timer) clearInterval(timer)
  timer = null
  if (!resultRecorded.value) {
    resultRecorded.value = true
    recordResult('minesweeper', 'win')
  }
  const key = `${BEST_PREFIX}${level.value}`
  if (!bestTime.value || elapsed.value < bestTime.value) {
    bestTime.value = elapsed.value
    localStorage.setItem(key, String(elapsed.value))
  }
  sfx('win')
  resultTimer = setTimeout(() => {
    if (disposed) return
    result.value = {
      show: true,
      tone: 'win',
      title: '雷区清扫完毕',
      subtitle: `用时 ${timeLabel.value}，${currentLevel.value.label}难度完成。`,
    }
  }, 500)
}

function lose(hitCell) {
  status.value = 'lost'
  if (timer) clearInterval(timer)
  timer = null
  for (const cell of board.value.flat()) {
    if (cell.mine) cell.revealed = true
    if (cell.flagged && !cell.mine) cell.wrong = true
  }
  hitCell.hit = true
  if (!resultRecorded.value) {
    resultRecorded.value = true
    recordResult('minesweeper', 'loss')
  }
  sfx('lose')
  resultTimer = setTimeout(() => {
    if (disposed) return
    result.value = {
      show: true,
      tone: 'loss',
      title: '踩到雷了',
      subtitle: '这一片雷区比想象中密一点，换个开局再试试。',
    }
  }, 650)
}

function chord(row, col) {
  if (status.value !== 'playing') return
  const cell = board.value[row]?.[col]
  if (!cell || !cell.revealed || cell.adjacent === 0) return
  const around = neighborsOf(row, col)
  const flagCount = around.filter((item) => item.flagged).length
  if (flagCount !== cell.adjacent) return
  for (const neighbor of around) {
    if (!neighbor.flagged && !neighbor.revealed) reveal(neighbor.row, neighbor.col)
  }
}

function onCellClick(row, col) {
  if (flagMode.value) toggleFlag(row, col)
  else reveal(row, col)
}

function setLevel(id) {
  if (level.value === id) return
  level.value = id
  newGame()
}

function toggleFlagMode() {
  flagMode.value = !flagMode.value
  sfx('tick')
}

function numberClass(value) {
  return value > 0 ? `n${value}` : ''
}

onMounted(() => {
  newGame()
})

onBeforeUnmount(() => {
  disposed = true
  if (timer) clearInterval(timer)
  if (resultTimer) clearTimeout(resultTimer)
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
        <div class="ms-hud">
          <div class="hud-cell">
            <span>剩余雷数</span>
            <strong>{{ remaining }}</strong>
          </div>
          <div class="hud-cell">
            <span>已用时间</span>
            <strong>{{ timeLabel }}</strong>
          </div>
          <button class="face-button" type="button" :title="status === 'ready' ? '等待开始' : '重新开局'" @click="newGame">
            {{ status === 'won' ? '😊' : status === 'lost' ? '😵' : '🙂' }}
          </button>
          <div class="hud-cell right">
            <span>进度</span>
            <strong>{{ revealedSafe }}/{{ totalSafe }}</strong>
          </div>
          <button class="flag-mode" type="button" :class="{ active: flagMode }" @click="toggleFlagMode">
            <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M5 16V3m0 1h8l-2 3 2 3H5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            插旗
          </button>
        </div>

        <div
          class="ms-board"
          :style="{ '--cols': currentLevel.cols, '--rows': currentLevel.rows }"
          @contextmenu.prevent
        >
          <button
            v-for="cell in board.flat()"
            :key="`${cell.row}-${cell.col}`"
            type="button"
            class="ms-cell"
            :class="{
              revealed: cell.revealed,
              flagged: cell.flagged,
              mine: cell.revealed && cell.mine,
              hit: cell.hit,
              wrong: cell.wrong,
            }"
            :aria-label="`第${cell.row + 1}行第${cell.col + 1}列`"
            @click="onCellClick(cell.row, cell.col)"
            @contextmenu.prevent="toggleFlag(cell.row, cell.col)"
            @dblclick="chord(cell.row, cell.col)"
          >
            <template v-if="cell.flagged && !cell.revealed">
              <span class="flag-mark">⚑</span>
            </template>
            <template v-else-if="cell.revealed && cell.mine">
              <span class="mine-mark">✹</span>
            </template>
            <template v-else-if="cell.revealed && cell.adjacent > 0">
              <span class="number" :class="numberClass(cell.adjacent)">{{ cell.adjacent }}</span>
            </template>
            <span v-if="cell.wrong" class="wrong-mark">×</span>
          </button>
        </div>

        <div class="ms-hint">
          <span>左键翻开 · 右键插旗</span>
          <span>首次点击周围一定安全</span>
          <span>{{ currentLevel.rows }} × {{ currentLevel.cols }} · {{ currentLevel.mines }} 雷</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>扫雷</span><span>MINES</span></div>
          <div class="ms-levels">
            <button
              v-for="item in LEVELS"
              :key="item.id"
              type="button"
              :class="{ active: level === item.id }"
              @click="setLevel(item.id)"
            >
              <strong>{{ item.label }}</strong>
              <span>{{ item.rows }}×{{ item.cols }} · {{ item.mines }}雷</span>
            </button>
          </div>
          <div class="side-row"><span class="label">状态</span><span class="value">{{ statusText }}</span></div>
          <div class="side-row"><span class="label">剩余雷数</span><span class="value">{{ remaining }}</span></div>
          <div class="side-row"><span class="label">最佳用时</span><span class="value">{{ bestTime !== null ? `${bestTime}s` : '—' }}</span></div>
          <div class="side-actions">
            <button class="btn btn-sm primary-soft" type="button" @click="newGame">重新布雷</button>
          </div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>怎么玩</span><span>HOW TO</span></div>
          <p class="tip">数字表示周围八格里的地雷数量。根据数字推断雷的位置，用右键或插旗模式标记。</p>
          <p class="tip">同时按下已翻开的数字周围的地雷数量相符的旗子，双击数字可以快速翻开周围安全格。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="resultLines"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.ms-hud {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 620px;
  margin: 0 auto 14px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.02);
}

.hud-cell {
  display: flex;
  flex-direction: column;
  min-width: 68px;
  padding: 0 11px;
  border-left: 1px solid var(--line);
}

.hud-cell:first-child {
  border-left: 0;
  padding-left: 0;
}

.hud-cell span {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
}

.hud-cell strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((16px) * var(--text-scale, 1));
  font-weight: 400;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.hud-cell.right {
  margin-left: auto;
  align-items: flex-end;
  padding-right: 4px;
}

.face-button {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin-left: auto;
  padding: 0;
  border: 1px solid rgba(143, 184, 216, 0.22);
  border-radius: 9px;
  background: rgba(143, 184, 216, 0.06);
  font-size: calc((17px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.face-button:hover {
  background: rgba(143, 184, 216, 0.12);
  transform: scale(1.04);
}

.flag-mode {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.flag-mode svg {
  width: 13px;
  height: 13px;
}

.flag-mode.active {
  border-color: rgba(229, 140, 120, 0.38);
  background: rgba(229, 140, 120, 0.09);
  color: #e2a091;
}

.ms-board {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: 3px;
  width: min(100%, calc(var(--cols) * 46px));
  margin: 0 auto;
  padding: 6px;
  border: 1px solid rgba(143, 184, 216, 0.13);
  border-radius: 12px;
  background: #101b18;
  box-shadow:
    inset 0 0 30px rgba(0, 0, 0, 0.28),
    0 22px 55px rgba(0, 0, 0, 0.28);
  touch-action: manipulation;
}

.ms-cell {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  padding: 0;
  border: 1px solid rgba(186, 215, 205, 0.1);
  border-radius: 4px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.09), transparent 55%),
    #2b4437;
  color: var(--text);
  font-family: var(--font-mono);
  cursor: pointer;
  transition: 0.12s;
  -webkit-tap-highlight-color: transparent;
}

.ms-cell:hover:not(.revealed) {
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.13), transparent 55%),
    #355244;
}

.ms-cell.revealed {
  border-color: rgba(186, 215, 205, 0.035);
  background: #0e1a15;
  box-shadow: inset 0 1px 5px rgba(0, 0, 0, 0.34);
  cursor: default;
}

.ms-cell.flagged {
  background:
    linear-gradient(145deg, rgba(229, 140, 120, 0.12), transparent 55%),
    #33453a;
}

.ms-cell.mine {
  background: rgba(157, 65, 54, 0.26);
  border-color: rgba(229, 140, 120, 0.22);
}

.ms-cell.hit {
  background: #9d4136;
  animation: hit-flash 0.7s ease;
}

@keyframes hit-flash {
  0% {
    background: #e3a091;
  }
  100% {
    background: #9d4136;
  }
}

.flag-mark {
  color: #dfa092;
  font-size: calc((clamp(11px, 2.2vw, 17px)) * var(--text-scale, 1));
  line-height: 1;
}

.mine-mark {
  color: #e2a091;
  font-size: calc((clamp(12px, 2.4vw, 19px)) * var(--text-scale, 1));
}

.number {
  font-size: calc((clamp(11px, 2.1vw, 17px)) * var(--text-scale, 1));
  font-weight: 600;
  line-height: 1;
}

.number.n1 {
  color: #8fb8d8;
}

.number.n2 {
  color: #8fd694;
}

.number.n3 {
  color: #e58c78;
}

.number.n4 {
  color: #b6a4e0;
}

.number.n5 {
  color: var(--gold);
}

.number.n6 {
  color: #8fd6c9;
}

.number.n7 {
  color: #d4b7a6;
}

.number.n8 {
  color: #aab5ad;
}

.wrong-mark {
  position: absolute;
  color: #e58c78;
  font-size: calc((clamp(15px, 2.8vw, 23px)) * var(--text-scale, 1));
  font-weight: 300;
}

.ms-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 620px;
  margin: 13px auto 0;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.ms-levels {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 12px;
}

.ms-levels button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.ms-levels button strong {
  color: var(--text-soft);
  font-size: calc((10px) * var(--text-scale, 1));
  font-weight: 500;
}

.ms-levels button span {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.ms-levels button:hover {
  border-color: rgba(143, 184, 216, 0.28);
}

.ms-levels button.active {
  border-color: rgba(143, 184, 216, 0.38);
  background: rgba(143, 184, 216, 0.08);
}

.ms-levels button.active strong {
  color: #b7d5ea;
}

.side-actions {
  margin-top: 13px;
}

.side-actions .btn {
  width: 100%;
}

.primary-soft {
  border-color: rgba(143, 184, 216, 0.3);
  background: rgba(143, 184, 216, 0.06);
  color: #a8c9df;
}

.primary-soft:hover {
  background: rgba(143, 184, 216, 0.12);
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

@media (max-width: 700px) {
  .ms-hud {
    gap: 6px;
    padding: 7px;
  }

  .hud-cell {
    min-width: 55px;
    padding: 0 7px;
  }

  .hud-cell strong {
    font-size: calc((14px) * var(--text-scale, 1));
  }

  .hud-cell.right {
    display: none;
  }

  .face-button {
    margin-left: 0;
  }

  .flag-mode {
    margin-left: auto;
  }

  .ms-hint span:nth-child(2) {
    display: none;
  }
}
</style>
