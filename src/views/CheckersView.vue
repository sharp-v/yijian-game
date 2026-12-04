<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  BLACK,
  BOARD_SIZE,
  CHECKERS_AI_LEVELS,
  RED,
  applyMove,
  chooseAIMove,
  createBoard,
  legalMoves,
  movesForCell,
  sideHasMoves,
} from '../games/checkers'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'
import { tapFeedback } from '../lib/haptics'

const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['back'])

const match = reactive({
  board: createBoard(),
  side: RED,
  difficulty: 'normal',
  winner: null,
  moves: 0,
})
const selected = ref(null)
const cursor = ref({ row: 5, col: 0 })
const thinking = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)
const history = ref([])
let aiTimer = null
let disposed = false

const legal = computed(() => legalMoves(match.board, match.side))
const selectedMoves = computed(() => {
  if (!selected.value) return []
  return legal.value.filter(
    (move) => move.from.row === selected.value.row && move.from.col === selected.value.col,
  )
})
const targets = computed(
  () => new Set(selectedMoves.value.map((move) => `${move.to.row},${move.to.col}`)),
)
const redCount = computed(() => match.board.flat().filter((piece) => piece?.side === RED).length)
const blackCount = computed(() => match.board.flat().filter((piece) => piece?.side === BLACK).length)
const difficultyLabel = computed(
  () => CHECKERS_AI_LEVELS.find((level) => level.id === match.difficulty)?.label ?? '进阶',
)
const myTurn = computed(() => match.side === RED && !match.winner && !thinking.value)

function stopAI() {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
  thinking.value = false
}

function newGame(record = true) {
  stopAI()
  match.board = createBoard()
  match.side = RED
  match.winner = null
  match.moves = 0
  selected.value = null
  thinking.value = false
  cursor.value = { row: 5, col: 0 }
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  history.value = []
  if (record) recordPlay('checkers')
  sfx('deal')
}

function snapshot() {
  return {
    board: match.board.map((row) => row.map((piece) => (piece ? { ...piece } : null))),
    side: match.side,
    moves: match.moves,
    winner: match.winner,
  }
}

function pushHistory() {
  history.value.push(snapshot())
  if (history.value.length > 60) history.value.shift()
}

function checkEnd(board, side) {
  if (sideHasMoves(board, side)) return false
  match.winner = side === RED ? BLACK : RED
  resultRecorded.value = false
  stopAI()
  const humanWon = match.winner === RED
  recordResult('checkers', humanWon ? 'win' : 'loss')
  resultRecorded.value = true
  sfx(humanWon ? 'win' : 'lose')
  result.value = {
    show: true,
    tone: humanWon ? 'win' : 'loss',
    title: humanWon ? '你赢了' : 'AI 获胜',
    subtitle: `共 ${match.moves} 手 · ${difficultyLabel.value}难度`,
  }
  return true
}

function switchTurn() {
  match.side = match.side === RED ? BLACK : RED
  selected.value = null
  if (checkEnd(match.board, match.side)) return
  if (match.side === BLACK) scheduleAI(420)
}

function performMove(move) {
  pushHistory()
  match.board = applyMove(match.board, move)
  match.moves += 1
  sfx(move.capture ? 'capture' : 'flip')
  tapFeedback(move.capture ? 16 : 6)
  if (move.capture) {
    const chain = movesForCell(match.board, move.to.row, move.to.col, match.side)
    if (chain.length) {
      selected.value = move.to
      return { chain: true }
    }
  }
  selected.value = null
  switchTurn()
  return { chain: false }
}

function cellClick(row, col) {
  if (!myTurn.value) return
  cursor.value = { row, col }
  const key = `${row},${col}`
  if (selected.value && targets.value.has(key)) {
    const move = selectedMoves.value.find(
      (candidate) => candidate.to.row === row && candidate.to.col === col,
    )
    if (move) performMove(move)
    return
  }
  const piece = match.board[row][col]
  if (piece?.side === RED && legal.value.some((move) => move.from.row === row && move.from.col === col)) {
    selected.value = { row, col }
    sfx('click')
    tapFeedback(5)
  } else {
    selected.value = null
  }
}

function scheduleAI(delay = 460) {
  if (disposed || match.winner) return
  stopAI()
  thinking.value = true
  aiTimer = setTimeout(() => {
    aiTimer = null
    thinking.value = false
    if (disposed || match.winner || match.side !== BLACK) return
    let guard = 0
    while (match.side === BLACK && !match.winner && guard < 8) {
      const move = chooseAIMove(match.board, BLACK, match.difficulty)
      if (!move) {
        match.winner = RED
        checkEnd(match.board, BLACK)
        return
      }
      performMove(move)
      guard += 1
    }
  }, delay)
}

function undo() {
  if (thinking.value || !history.value.length) return
  stopAI()
  const previous = history.value.pop()
  match.board = previous.board
  match.side = previous.side
  match.moves = previous.moves
  match.winner = null
  selected.value = null
  result.value.show = false
  sfx('click')
  if (match.side === BLACK) scheduleAI(300)
}

function onKey(event) {
  if (!myTurn.value) return
  const moves = {
    ArrowUp: { row: -1, col: 0 },
    ArrowDown: { row: 1, col: 0 },
    ArrowLeft: { row: 0, col: -1 },
    ArrowRight: { row: 0, col: 1 },
  }
  if (moves[event.key]) {
    event.preventDefault()
    cursor.value = {
      row: Math.max(0, Math.min(7, cursor.value.row + moves[event.key].row)),
      col: Math.max(0, Math.min(7, cursor.value.col + moves[event.key].col)),
    }
    sfx('tick')
    return
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    cellClick(cursor.value.row, cursor.value.col)
    return
  }
  if (event.key === 'Escape') {
    selected.value = null
  }
}

onMounted(() => {
  recordPlay('checkers')
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  disposed = true
  stopAI()
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" :disabled="!history.length || thinking" @click="undo">悔棋</button>
      <button class="btn btn-sm" type="button" @click="newGame()">重开</button>
    </template>

    <div class="play-layout">
      <section class="play-main checkers-main">
        <div class="checkers-toolbar">
          <div class="checkers-turn">
            <span class="status-dot" :class="{ thinking }"></span>
            <strong v-if="match.winner">{{ match.winner === RED ? '你赢了' : 'AI 获胜' }}</strong>
            <strong v-else-if="thinking">AI 思考中…</strong>
            <strong v-else>{{ match.side === RED ? '轮到你走' : 'AI 回合' }}</strong>
          </div>
          <div class="checkers-levels">
            <button
              v-for="level in CHECKERS_AI_LEVELS"
              :key="level.id"
              type="button"
              :class="{ active: match.difficulty === level.id }"
              @click="match.difficulty = level.id"
            >
              {{ level.label }}
            </button>
          </div>
        </div>

        <div class="checkers-stage">
          <div class="checkers-board" :class="{ 'is-over': match.winner }">
            <button
              v-for="(piece, index) in match.board.flat()"
              :key="index"
              type="button"
              class="checkers-cell"
              :class="{
                dark: (Math.floor(index / BOARD_SIZE) + (index % BOARD_SIZE)) % 2 === 1,
                selected: selected && selected.row === Math.floor(index / BOARD_SIZE) && selected.col === index % BOARD_SIZE,
                focused: cursor.row === Math.floor(index / BOARD_SIZE) && cursor.col === index % BOARD_SIZE,
                target: targets.has(`${Math.floor(index / BOARD_SIZE)},${index % BOARD_SIZE}`),
              }"
              :aria-label="piece ? `${piece.side === RED ? '红' : '黑'}棋${piece.king ? '王' : ''}` : '空位'"
              @click="cellClick(Math.floor(index / BOARD_SIZE), index % BOARD_SIZE)"
            >
              <span v-if="piece" class="checkers-piece" :class="[piece.side, { king: piece.king }]">
                <i v-if="piece.king">王</i>
              </span>
              <span v-else-if="targets.has(`${Math.floor(index / BOARD_SIZE)},${index % BOARD_SIZE}`)" class="checkers-dot"></span>
            </button>
          </div>
        </div>

        <div class="checkers-foot">
          <span>红 {{ redCount }}</span>
          <span>黑 {{ blackCount }}</span>
          <span>{{ match.moves }} 手</span>
          <span>吃子必须连吃</span>
          <span>方向键移动 · 回车确认</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>对局</span><span>CHECKERS</span></div>
          <div class="side-row"><span class="label">你的棋子</span><span class="value">{{ redCount }} 枚</span></div>
          <div class="side-row"><span class="label">AI 棋子</span><span class="value">{{ blackCount }} 枚</span></div>
          <div class="side-row"><span class="label">已走</span><span class="value">{{ match.moves }} 手</span></div>
          <div class="side-row"><span class="label">AI 难度</span><span class="value">{{ difficultyLabel }}</span></div>
        </div>
        <div class="side-card">
          <div class="side-card-title"><span>规则</span><span>RULES</span></div>
          <p class="checkers-rule">红棋向上走，黑棋向下走；只能走斜线。</p>
          <p class="checkers-rule">有吃子时必须吃，连续跳过多个棋子可以连吃。</p>
          <p class="checkers-rule">走到对方底线升为王，王可以前后左右斜走。</p>
          <p class="checkers-rule">对方无子可动或棋子被吃光即获胜。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      @restart="newGame()"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.checkers-main {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.checkers-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.checkers-turn {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.checkers-turn strong {
  color: var(--text);
  font-weight: 500;
}

.checkers-levels {
  display: flex;
  gap: 3px;
}

.checkers-levels button {
  height: 27px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.checkers-levels button.active {
  border-color: rgba(var(--gold-rgb), 0.3);
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
}

.checkers-stage {
  display: grid;
  place-items: center;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(5, 12, 8, 0.28);
}

.checkers-board {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  width: min(68vh, 560px, 100%);
  aspect-ratio: 1;
  overflow: hidden;
  border: 1px solid rgba(220, 180, 110, 0.25);
  border-radius: 6px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35);
}

.checkers-board.is-over {
  opacity: 0.9;
}

.checkers-cell {
  position: relative;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  background: #c7a978;
  cursor: pointer;
}

.checkers-cell.dark {
  background: #4e3a28;
}

.checkers-cell.selected {
  box-shadow: inset 0 0 0 3px rgba(255, 221, 135, 0.85);
}

.checkers-cell.focused {
  outline: 2px solid rgba(255, 236, 177, 0.65);
  outline-offset: -2px;
}

.checkers-cell.target::after {
  content: '';
  width: 22%;
  height: 22%;
  border-radius: 50%;
  background: rgba(255, 219, 120, 0.6);
}

.checkers-piece {
  width: 72%;
  height: 72%;
  display: grid;
  place-items: center;
  border-radius: 50%;
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
  animation: checker-enter 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
  transition: transform 0.15s ease;
}

@keyframes checker-enter {
  from {
    opacity: 0;
    transform: scale(0.82);
  }
}

@media (prefers-reduced-motion: reduce) {
  .checkers-piece {
    animation: none;
  }
}

.checkers-piece:hover {
  transform: scale(1.06);
}

.checkers-piece.red {
  background: radial-gradient(circle at 35% 30%, #d8836d, #933b2f 72%);
  border: 1px solid #6f2a20;
}

.checkers-piece.black {
  background: radial-gradient(circle at 35% 30%, #59645b, #171d19 72%);
  border: 1px solid #0b0f0c;
}

.checkers-piece i {
  color: rgba(255, 236, 186, 0.9);
  font-size: clamp(8px, 1.5vw, 14px);
  font-style: normal;
}

.checkers-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.checkers-rule {
  margin-top: 7px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.7;
}

@media (max-width: 600px) {
  .checkers-toolbar {
    padding: 0 2px;
  }

  .checkers-levels button {
    height: 26px;
    padding: 0 7px;
  }

  .checkers-board {
    width: min(86vw, 430px);
  }
}
</style>
