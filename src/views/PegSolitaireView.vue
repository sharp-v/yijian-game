<script setup>
import { computed, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  PEG_SIZE,
  createPegBoard,
  isPegSolved,
  pegCount,
  pegJump,
  validPegMoves,
} from '../games/pegsolitaire'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const board = ref(createPegBoard())
const selected = ref(null)
const moves = ref(0)
const best = ref(0)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)

const pegTotal = computed(() => pegCount(board.value))
const possibleMoves = computed(() => validPegMoves(board.value))
const selectedMoves = computed(() =>
  selected.value
    ? possibleMoves.value.filter(
        (move) => move.from.row === selected.value.row && move.from.col === selected.value.col,
      )
    : [],
)
const destinations = computed(() => new Set(selectedMoves.value.map((move) => `${move.to.row}-${move.to.col}`)))
const fromCells = computed(() => new Set(possibleMoves.value.map((move) => `${move.from.row}-${move.from.col}`)))
const cellList = Array.from({ length: PEG_SIZE * PEG_SIZE }, (_, index) => ({
  row: Math.floor(index / PEG_SIZE),
  col: index % PEG_SIZE,
}))

function readBest() {
  try {
    return Number(localStorage.getItem('yijian.peg.best.v1')) || 0
  } catch {
    return 0
  }
}

function newGame() {
  board.value = createPegBoard()
  selected.value = null
  moves.value = 0
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  recordPlay('pegsolitaire')
  sfx('deal')
}

function cellState(row, col) {
  return board.value[row]?.[col]
}

function pick(row, col) {
  if (resultRecorded.value) return
  const value = cellState(row, col)
  if (selected.value) {
    const move = selectedMoves.value.find((item) => item.to.row === row && item.to.col === col)
    if (move) {
      applyJump(move)
      return
    }
  }
  if (value === 1) {
    selected.value = { row, col }
    sfx('click')
  } else {
    selected.value = null
  }
}

function applyJump(move) {
  board.value = pegJump(board.value, move)
  selected.value = null
  moves.value += 1
  sfx('place')
  if (isPegSolved(board.value)) {
    win()
    return
  }
  if (!validPegMoves(board.value).length) lose()
}

function win() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  if (!best.value || pegTotal.value < best.value) {
    best.value = pegTotal.value
    try {
      localStorage.setItem('yijian.peg.best.v1', String(best.value))
    } catch {
      /* noop */
    }
  }
  recordResult('pegsolitaire', 'win')
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '最后一枚棋子',
    subtitle: `用了 ${moves.value} 步，棋盘上只剩一枚棋子`,
  }
}

function lose() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  recordResult('pegsolitaire', 'loss')
  sfx('lose')
  result.value = {
    show: true,
    tone: 'loss',
    title: '没有可跳的棋了',
    subtitle: `还剩 ${pegTotal.value} 枚棋子 · 用了 ${moves.value} 步`,
  }
}

function resetSelection() {
  selected.value = null
  sfx('click')
}

onMounted(() => {
  best.value = readBest()
  newGame()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="newGame">重新开始</button>
    </template>

    <div class="play-layout">
      <section class="play-main peg-main">
        <div class="peg-status">
          <div>
            <span class="eyebrow">PEG SOLITAIRE</span>
            <strong>{{ pegTotal === 1 ? '只剩最后一枚' : `还剩 ${pegTotal} 枚棋子` }}</strong>
          </div>
          <span class="peg-moves">{{ moves }} 步</span>
        </div>

        <div
          class="peg-board"
          :style="{ '--peg-size': PEG_SIZE }"
          @click.self="resetSelection"
        >
          <template v-for="cell in cellList" :key="`${cell.row}-${cell.col}`">
            <div
              v-if="cellState(cell.row, cell.col) === null"
              class="peg-hole invalid"
            ></div>
            <button
              v-else
              class="peg-hole"
              :class="{
                filled: cellState(cell.row, cell.col) === 1,
                empty: cellState(cell.row, cell.col) === 0,
                selected: selected?.row === cell.row && selected?.col === cell.col,
                target: destinations.has(`${cell.row}-${cell.col}`),
                movable: fromCells.has(`${cell.row}-${cell.col}`),
              }"
              type="button"
              :aria-label="`第 ${cell.row + 1} 行第 ${cell.col + 1} 列，${cellState(cell.row, cell.col) === 1 ? '有棋子' : '空位'}`"
              @click="pick(cell.row, cell.col)"
            >
              <span v-if="cellState(cell.row, cell.col) === 1" class="peg-piece"></span>
              <span v-if="destinations.has(`${cell.row}-${cell.col}`)" class="peg-target-dot"></span>
            </button>
          </template>
        </div>

        <div class="peg-legend">
          <span><i class="peg-dot filled-dot"></i>棋子</span>
          <span><i class="peg-dot empty-dot"></i>空位</span>
          <span><i class="peg-dot target-dot"></i>可落点</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>局面</span><span>STATE</span></div>
          <div class="side-row"><span class="label">剩余棋子</span><span class="value">{{ pegTotal }}</span></div>
          <div class="side-row"><span class="label">步数</span><span class="value">{{ moves }}</span></div>
          <div class="side-row"><span class="label">最佳剩余</span><span class="value">{{ best || '—' }}</span></div>
          <div class="side-row"><span class="label">可跳步数</span><span class="value">{{ possibleMoves.length }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>先点一枚棋子，再点它跳向的空位。棋子必须沿横向或纵向跳过一枚相邻棋子，落到空位，被跳过的棋子会被拿走。</p>
          <p>目标是把棋盘清到只剩一枚棋子。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '剩余棋子', value: String(pegTotal) },
        { label: '步数', value: String(moves) },
        { label: '最佳', value: best ? String(best) : '—' },
      ]"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.peg-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-height: 520px;
}

.peg-status {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  width: min(100%, 420px);
}

.peg-status > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.peg-status strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((21px) * var(--text-scale, 1));
  font-weight: 500;
}

.peg-moves {
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((12px) * var(--text-scale, 1));
}

.peg-board {
  display: grid;
  grid-template-columns: repeat(var(--peg-size), minmax(0, 1fr));
  gap: 5px;
  width: min(100%, 420px);
  padding: 13px;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: 18px;
  background:
    radial-gradient(300px 240px at 50% 45%, rgba(var(--accent-rgb), 0.06), transparent 72%),
    rgba(5, 12, 8, 0.36);
}

.peg-hole {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  cursor: pointer;
}

.peg-hole.invalid {
  cursor: default;
}

.peg-hole:not(.invalid) {
  border-color: rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--accent-rgb), 0.025);
}

.peg-hole.empty {
  background: rgba(var(--accent-rgb), 0.045);
}

.peg-hole.movable:not(.selected) .peg-piece {
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.22), 0 4px 12px rgba(0, 0, 0, 0.25);
}

.peg-hole.target {
  border-color: rgba(var(--gold-rgb), 0.48);
  background: rgba(var(--gold-rgb), 0.09);
}

.peg-hole.selected {
  border-color: var(--gold);
  background: rgba(var(--gold-rgb), 0.12);
}

.peg-piece {
  display: block;
  width: 60%;
  height: 60%;
  border: 1px solid rgba(var(--gold-rgb), 0.55);
  border-radius: 50%;
  background:
    radial-gradient(circle at 34% 28%, rgba(255, 255, 255, 0.5), transparent 25%),
    linear-gradient(145deg, var(--gold), #8f6733);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
  transition: transform 0.16s, box-shadow 0.16s;
}

.peg-hole.selected .peg-piece {
  transform: scale(1.1);
  box-shadow: 0 0 18px rgba(var(--gold-rgb), 0.5);
}

.peg-target-dot {
  position: absolute;
  width: 18%;
  height: 18%;
  border-radius: 50%;
  background: var(--gold);
  opacity: 0.8;
}

.peg-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.peg-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.peg-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.filled-dot {
  background: var(--gold);
}

.empty-dot {
  border: 1px solid var(--faint);
}

.target-dot {
  background: var(--jade);
}

@media (max-width: 600px) {
  .peg-main {
    min-height: 0;
    gap: 12px;
  }

  .peg-board {
    gap: 3px;
    padding: 8px;
    border-radius: 13px;
  }

  .peg-hole {
    border-radius: 6px;
  }

  .peg-status strong {
    font-size: calc((18px) * var(--text-scale, 1));
  }
}
</style>
