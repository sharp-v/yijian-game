<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  SUDOKU_LEVELS,
  SUDOKU_SIZE,
  findConflicts,
  formatSudokuTime,
  generatePuzzle,
  isSolved,
} from '../games/sudoku'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_PREFIX = 'yijian.sudoku.best.'
const difficulty = ref('normal')
const puzzle = ref(Array.from({ length: SUDOKU_SIZE }, () => Array(SUDOKU_SIZE).fill(0)))
const board = ref(Array.from({ length: SUDOKU_SIZE }, () => Array(SUDOKU_SIZE).fill(0)))
const solution = ref(null)
const selected = ref(null)
const seconds = ref(0)
const running = ref(false)
const paused = ref(false)
const hints = ref(0)
const mistakes = ref(0)
const best = ref(0)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const timer = ref(null)

const given = computed(() => puzzle.value.map((row) => row.map((value) => value !== 0)))
const conflicts = computed(() => findConflicts(board.value))
const selectedValue = computed(() => {
  if (!selected.value) return 0
  return board.value[selected.value.row][selected.value.col]
})
const difficultyLabel = computed(
  () => SUDOKU_LEVELS.find((item) => item.id === difficulty.value)?.label ?? '进阶',
)
const timeLabel = computed(() => formatSudokuTime(seconds.value))
const filled = computed(() => board.value.flat().filter(Boolean).length)
const progress = computed(() => Math.round((filled.value / 81) * 100))
const numberCounts = computed(() => {
  const counts = Array(10).fill(0)
  for (const row of board.value) {
    for (const value of row) if (value) counts[value] += 1
  }
  return counts
})

function bestKey() {
  return `${BEST_PREFIX}${difficulty.value}`
}

function readBest() {
  try {
    return Number(localStorage.getItem(bestKey())) || 0
  } catch {
    return 0
  }
}

function saveBest() {
  try {
    if (!best.value || seconds.value < best.value) {
      best.value = seconds.value
      localStorage.setItem(bestKey(), String(seconds.value))
    }
  } catch {
    /* noop */
  }
}

function stopTimer() {
  if (timer.value) window.clearInterval(timer.value)
  timer.value = null
}

function startTimer() {
  stopTimer()
  timer.value = window.setInterval(() => {
    if (running.value && !paused.value) seconds.value += 1
  }, 1000)
}

function start() {
  const generated = generatePuzzle(difficulty.value)
  puzzle.value = generated.puzzle
  board.value = generated.puzzle.map((row) => row.slice())
  solution.value = generated.solution
  selected.value = null
  seconds.value = 0
  hints.value = 0
  mistakes.value = 0
  paused.value = false
  running.value = true
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  best.value = readBest()
  recordPlay('sudoku')
  startTimer()
  sfx('deal')
}

function selectCell(row, col) {
  if (given.value[row][col] || !running.value || paused.value) return
  selected.value = { row, col }
  sfx('click')
}

function setNumber(value) {
  if (!selected.value || !running.value || paused.value) return
  const { row, col } = selected.value
  if (given.value[row][col]) return
  board.value[row][col] = value
  if (value && solution.value && value !== solution.value[row][col]) {
    mistakes.value += 1
    sfx('error')
  } else {
    sfx('place')
  }
  checkWin()
}

function erase() {
  if (!selected.value || !running.value || paused.value) return
  const { row, col } = selected.value
  if (given.value[row][col]) return
  board.value[row][col] = 0
  sfx('click')
}

function hint() {
  if (!running.value || paused.value) return
  let target = selected.value
  if (!target || given.value[target.row][target.col] || board.value[target.row][target.col]) {
    target = null
    for (let row = 0; row < SUDOKU_SIZE && !target; row += 1) {
      for (let col = 0; col < SUDOKU_SIZE; col += 1) {
        if (!given.value[row][col] && !board.value[row][col]) {
          target = { row, col }
          break
        }
      }
    }
  }
  if (!target || !solution.value) return
  board.value[target.row][target.col] = solution.value[target.row][target.col]
  selected.value = target
  hints.value += 1
  sfx('tick')
  checkWin()
}

function checkWin() {
  if (!isSolved(board.value)) return
  running.value = false
  stopTimer()
  saveBest()
  recordResult('sudoku', 'win')
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '数独完成',
    subtitle: `${difficultyLabel.value} · ${timeLabel.value} · 提示 ${hints.value} 次`,
  }
}

function checkErrors() {
  if (conflicts.value.size) {
    sfx('error')
    return
  }
  sfx('tick')
}

function togglePause() {
  if (!running.value) return
  paused.value = !paused.value
}

function onKey(event) {
  if (!running.value || paused.value) return
  if (event.key >= '1' && event.key <= '9') {
    event.preventDefault()
    setNumber(Number(event.key))
    return
  }
  if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
    event.preventDefault()
    erase()
    return
  }
  if (!selected.value) return
  const { row, col } = selected.value
  let next = null
  if (event.key === 'ArrowUp') next = { row: Math.max(0, row - 1), col }
  else if (event.key === 'ArrowDown') next = { row: Math.min(8, row + 1), col }
  else if (event.key === 'ArrowLeft') next = { row, col: Math.max(0, col - 1) }
  else if (event.key === 'ArrowRight') next = { row, col: Math.min(8, col + 1) }
  if (next) {
    event.preventDefault()
    if (!given.value[next.row][next.col]) selected.value = next
  }
}

function setDifficulty(next) {
  if (difficulty.value === next) return
  difficulty.value = next
  start()
}

onMounted(() => {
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
      <button class="btn btn-sm" type="button" @click="start">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main sudoku-main">
        <div class="sudoku-stage">
          <div class="sudoku-head">
            <div>
              <span class="eyebrow">SUDOKU · {{ difficultyLabel }}</span>
              <h3>{{ timeLabel }}</h3>
            </div>
            <div class="sudoku-progress">
              <span>{{ filled }} / 81</span>
              <div class="progress-track"><i :style="{ width: `${progress}%` }"></i></div>
            </div>
          </div>

          <div class="sudoku-board" :class="{ paused }">
            <button
              v-for="index in 81"
              :key="index"
              type="button"
              class="sudoku-cell"
              :class="{
                given: given[Math.floor((index - 1) / 9)][(index - 1) % 9],
                selected: selected && selected.row === Math.floor((index - 1) / 9) && selected.col === (index - 1) % 9,
                conflict: conflicts.has(`${Math.floor((index - 1) / 9)}-${(index - 1) % 9}`),
                'box-right': ((index - 1) % 9) % 3 === 2 && (index - 1) % 9 !== 8,
                'box-bottom': Math.floor((index - 1) / 9) % 3 === 2 && Math.floor((index - 1) / 9) !== 8,
              }"
              @click="selectCell(Math.floor((index - 1) / 9), (index - 1) % 9)"
            >
              <span v-if="board[Math.floor((index - 1) / 9)][(index - 1) % 9]">
                {{ board[Math.floor((index - 1) / 9)][(index - 1) % 9] }}
              </span>
              <span v-else class="empty-mark"></span>
            </button>
          </div>

          <div class="sudoku-pad">
            <button
              v-for="value in 9"
              :key="value"
              type="button"
              class="sudoku-num"
              :class="{ done: numberCounts[value] >= 9 }"
              @click="setNumber(value)"
            >
              {{ value }}
              <em>{{ numberCounts[value] }}/9</em>
            </button>
            <button type="button" class="sudoku-num erase" @click="erase">擦</button>
            <button type="button" class="sudoku-num hint" @click="hint">提示</button>
            <button type="button" class="sudoku-num check" @click="checkErrors">检查</button>
          </div>

          <div v-if="paused" class="sudoku-pause">
            <span class="eyebrow">PAUSED</span>
            <strong>已暂停</strong>
            <button class="btn btn-sm" type="button" @click="togglePause">继续</button>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>数独</span><span>SUDOKU</span></div>
          <div class="side-row"><span class="label">难度</span><span class="value">{{ difficultyLabel }}</span></div>
          <div class="side-row"><span class="label">用时</span><span class="value">{{ timeLabel }}</span></div>
          <div class="side-row"><span class="label">提示</span><span class="value">{{ hints }} 次</span></div>
          <div class="side-row"><span class="label">错误</span><span class="value">{{ mistakes }}</span></div>
          <div class="side-row"><span class="label">最佳</span><span class="value">{{ best ? formatSudokuTime(best) : '—' }}</span></div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>难度</span><span>LEVEL</span></div>
          <div class="sudoku-levels">
            <button
              v-for="level in SUDOKU_LEVELS"
              :key="level.id"
              type="button"
              :class="{ active: difficulty === level.id }"
              @click="setDifficulty(level.id)"
            >
              {{ level.label }}
            </button>
          </div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>每行、每列、每个 3×3 宫内都要填入 1–9，且不能重复。</p>
          <p>点击空格后用数字键或数字面板填数；Backspace 擦除，方向键移动。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '用时', value: timeLabel },
        { label: '难度', value: difficultyLabel },
        { label: '提示', value: `${hints} 次` },
      ]"
      @restart="start"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.sudoku-main {
  padding: 16px;
}

.sudoku-stage {
  position: relative;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(420px 300px at 50% 0%, rgba(143, 184, 216, 0.13), transparent 70%),
    linear-gradient(155deg, #182c26, #0c1812);
  box-shadow: var(--shadow-lg);
}

.sudoku-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 13px;
}

.sudoku-head .eyebrow {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.sudoku-head h3 {
  margin-top: 3px;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((24px) * var(--text-scale, 1));
  font-weight: 400;
}

.sudoku-progress {
  width: 150px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  text-align: right;
}

.progress-track {
  height: 3px;
  margin-top: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(var(--line-rgb), 0.08);
}

.progress-track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #8fb8d8, var(--jade));
  transition: width 0.2s;
}

.sudoku-board {
  display: grid;
  grid-template-columns: repeat(9, 1fr);
  max-width: 486px;
  margin: 0 auto;
  overflow: hidden;
  border: 2px solid rgba(210, 235, 216, 0.45);
  border-radius: 8px;
  background: rgba(210, 235, 216, 0.45);
  transition: filter 0.2s;
}

.sudoku-board.paused {
  filter: blur(3px);
}

.sudoku-cell {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  padding: 0;
  border: 0;
  border-right: 1px solid rgba(210, 235, 216, 0.18);
  border-bottom: 1px solid rgba(210, 235, 216, 0.18);
  background: #12271e;
  color: #b8d6c2;
  font-family: var(--font-display);
  font-size: calc((clamp(15px, 2.4vw, 24px)) * var(--text-scale, 1));
  cursor: pointer;
  transition: background 0.12s;
}

.sudoku-cell:nth-child(9n) {
  border-right: 0;
}

.sudoku-cell:nth-last-child(-n + 9) {
  border-bottom: 0;
}

.sudoku-cell.box-right {
  border-right: 2px solid rgba(210, 235, 216, 0.45);
}

.sudoku-cell.box-bottom {
  border-bottom: 2px solid rgba(210, 235, 216, 0.45);
}

.sudoku-cell.given {
  color: #e8e0cd;
  background: #193227;
  cursor: default;
}

.sudoku-cell:not(.given):hover {
  background: #1d3d2d;
}

.sudoku-cell.selected {
  background: rgba(var(--accent-rgb), 0.16);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.5);
}

.sudoku-cell.conflict {
  color: #e58c78;
  background: rgba(229, 140, 120, 0.09);
}

.pad-grid {
  display: grid;
}

.sudoku-pad {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 5px;
  max-width: 486px;
  margin: 12px auto 0;
}

.sudoku-num {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 36px;
  border: 1px solid rgba(220, 238, 224, 0.1);
  border-radius: 5px;
  background: rgba(8, 20, 14, 0.25);
  color: var(--text-soft);
  font-family: var(--font-display);
  font-size: calc((16px) * var(--text-scale, 1));
  cursor: pointer;
}

.sudoku-num em {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  font-style: normal;
}

.sudoku-num:hover {
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.06);
}

.sudoku-num.done {
  opacity: 0.4;
}

.sudoku-num.erase,
.sudoku-num.hint,
.sudoku-num.check {
  font-family: var(--font-sans);
  font-size: calc((9px) * var(--text-scale, 1));
}

.sudoku-num.hint {
  color: #d9bd84;
}

.sudoku-pause {
  position: absolute;
  inset: 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 12px;
  background: rgba(5, 13, 9, 0.68);
  color: var(--text);
  backdrop-filter: blur(3px);
}

.sudoku-pause .eyebrow {
  color: #8fb8d8;
  font-size: calc((8px) * var(--text-scale, 1));
}

.sudoku-pause strong {
  font-family: var(--font-display);
  font-size: calc((26px) * var(--text-scale, 1));
  font-weight: 500;
}

.sudoku-levels {
  display: flex;
  gap: 5px;
}

.sudoku-levels button {
  flex: 1;
  height: 28px;
  border: 1px solid rgba(220, 238, 224, 0.1);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.sudoku-levels button.active {
  border-color: rgba(143, 184, 216, 0.35);
  background: rgba(143, 184, 216, 0.09);
  color: #b7d6ea;
}

.tip-card p {
  margin-bottom: 8px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.7;
}

.tip-card p:last-child {
  margin-bottom: 0;
}

@media (max-width: 680px) {
  .sudoku-main {
    padding: 8px;
  }

  .sudoku-stage {
    padding: 10px;
  }

  .sudoku-board {
    max-width: 100%;
  }

  .sudoku-pad {
    grid-template-columns: repeat(3, 1fr);
    max-width: 100%;
  }

  .sudoku-head h3 {
    font-size: calc((19px) * var(--text-scale, 1));
  }

  .sudoku-progress {
    width: 110px;
  }

  .sudoku-pause {
    inset: 10px;
  }
}
</style>
