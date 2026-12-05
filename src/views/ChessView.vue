<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  CHESS_PIECES,
  applyChessMove,
  chessStatus,
  chooseChessMove,
  createChessGame,
  findKing,
  legalMoves,
  pieceName,
  squareName,
} from '../games/chess'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const SYMBOLS = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
}

const match = ref(createChessGame())
const mode = ref('ai')
const selected = ref(null)
const snapshots = ref([])
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)
let aiTimer = null
let disposed = false

const rows = [0, 1, 2, 3, 4, 5, 6, 7]
const squares = rows.flatMap((row) => rows.map((col) => ({ row, col })))
const status = computed(() => chessStatus(match.value))
const checkedKing = computed(() => (status.value.type === 'check' ? findKing(match.value.board, match.value.turn) : null))
const isHumanTurn = computed(() => !result.value.show && (mode.value === 'pvp' || match.value.turn === 'w'))
const legalTargets = computed(() => {
  if (!selected.value || !isHumanTurn.value) return []
  return legalMoves(match.value, selected.value.row, selected.value.col)
})
const legalSet = computed(() => new Set(legalTargets.value.map((move) => `${move.row}-${move.col}`)))
const selectedPiece = computed(() => (selected.value ? match.value.board[selected.value.row][selected.value.col] : null))
const captured = computed(() => match.value.history.filter((move) => move.captured).map((move) => move.captured))
const historyRows = computed(() => match.value.history.slice(-8).reverse())
const statusText = computed(() => {
  if (status.value.type === 'checkmate') return status.value.winner === 'w' ? '白方将死黑王' : '黑方将死白王'
  if (status.value.type === 'stalemate') return '无子可动 · 和棋'
  if (status.value.type === 'check') return match.value.turn === 'w' ? '白方被将军' : '黑方被将军'
  return match.value.turn === 'w' ? '白方走棋' : mode.value === 'ai' ? 'AI 正在思考' : '黑方走棋'
})
const turnLabel = computed(() => (match.value.turn === 'w' ? '白方' : '黑方'))
const lastMove = computed(() => match.value.history[match.value.history.length - 1] ?? null)
const modeLabel = computed(() => (mode.value === 'ai' ? '人机对战' : '双人同屏'))

function stopAI() {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
}

function newGame() {
  stopAI()
  match.value = createChessGame()
  snapshots.value = []
  selected.value = null
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  recordPlay('chess')
  sfx('deal')
}

function setMode(next) {
  if (mode.value === next) return
  mode.value = next
  newGame()
}

function pieceSymbol(piece) {
  return piece ? SYMBOLS[piece] ?? '' : ''
}

function pieceClass(piece) {
  if (!piece) return ''
  return piece === piece.toUpperCase() ? 'white' : 'black'
}

function isSelected(row, col) {
  return selected.value?.row === row && selected.value?.col === col
}

function isLegal(row, col) {
  return legalSet.value.has(`${row}-${col}`)
}

function canSelect(row, col) {
  const piece = match.value.board[row][col]
  if (!piece || !isHumanTurn.value) return false
  if (mode.value === 'ai' && match.value.turn !== 'w') return false
  return piece === piece.toUpperCase() ? match.value.turn === 'w' : match.value.turn === 'b'
}

function choose(row, col) {
  if (selected.value && isLegal(row, col)) {
    commit(selected.value, { row, col })
    return
  }
  if (canSelect(row, col)) {
    selected.value = { row, col }
    sfx('click')
    return
  }
  selected.value = null
}

function commit(from, to) {
  if (result.value.show) return
  const next = applyChessMove(match.value, from, to)
  if (!next) return  snapshots.value = [...snapshots.value, match.value]
  match.value = next
  selected.value = null
  const move = next.history[next.history.length - 1]
  sfx(move.captured ? 'capture' : move.castle ? 'flip' : 'place')
  if (finishIfOver()) return
  scheduleAI()
}

function scheduleAI() {
  stopAI()
  if (disposed || mode.value !== 'ai' || result.value.show || match.value.turn !== 'b') return
  aiTimer = window.setTimeout(() => {
    aiTimer = null
    if (disposed || mode.value !== 'ai' || result.value.show || match.value.turn !== 'b') return
    const move = chooseChessMove(match.value)
    if (!move) return
    const next = applyChessMove(match.value, move.from, move)
    if (!next) return
    snapshots.value = [...snapshots.value, match.value]
    match.value = next
    const record = next.history[next.history.length - 1]
    sfx(record.captured ? 'capture' : record.castle ? 'flip' : 'place')
    finishIfOver()
  }, 420)
}

function finishIfOver() {
  if (resultRecorded.value) return false
  if (status.value.type === 'checkmate') {
    resultRecorded.value = true
    const whiteWins = status.value.winner === 'w'
    const humanWins = mode.value === 'pvp' ? whiteWins : whiteWins
    recordResult('chess', humanWins ? 'win' : 'loss')
    sfx(humanWins ? 'win' : 'lose')
    result.value = {
      show: true,
      tone: humanWins ? 'win' : 'loss',
      title: whiteWins ? '白方将死黑王' : '黑方将死白王',
      subtitle: `${modeLabel.value} · 白方先手 · 第 ${match.value.fullmove} 回合`,
    }
    return true
  }
  if (status.value.type === 'stalemate') {
    resultRecorded.value = true
    recordResult('chess', 'draw')
    sfx('tick')
    result.value = {
      show: true,
      tone: 'draw',
      title: '无子可动 · 和棋',
      subtitle: `${modeLabel.value} · 白方先手 · 第 ${match.value.fullmove} 回合`,
    }
    return true
  }
  return false
}

function undo() {
  stopAI()
  if (!snapshots.value.length) return
  let previous = snapshots.value[snapshots.value.length - 1]
  if (mode.value === 'ai' && snapshots.value.length >= 2 && match.value.turn === 'w') {
    previous = snapshots.value[snapshots.value.length - 2]
    snapshots.value = snapshots.value.slice(0, -2)
  } else {
    snapshots.value = snapshots.value.slice(0, -1)
  }
  match.value = previous
  selected.value = null
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  resultRecorded.value = false
  sfx('flip')
}

onMounted(() => {
  newGame()
})

onBeforeUnmount(() => {
  disposed = true
  stopAI()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <div class="chess-mode">
        <button type="button" :class="{ active: mode === 'ai' }" @click="setMode('ai')">人机</button>
        <button type="button" :class="{ active: mode === 'pvp' }" @click="setMode('pvp')">双人</button>
      </div>
      <button class="btn btn-sm" type="button" :disabled="!snapshots.length" @click="undo">悔棋</button>
      <button class="btn btn-sm" type="button" @click="newGame">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main chess-main">
        <div class="chess-status">
          <div>
            <span class="eyebrow">CHESS · {{ modeLabel }}</span>
            <strong>{{ statusText }}</strong>
          </div>
          <div class="chess-turn">
            <span class="turn-stone" :class="match.turn === 'w' ? 'white' : 'black'"></span>
            <span>{{ turnLabel }}</span>
            <span class="chess-move-no">#{{ match.fullmove }}</span>
          </div>
        </div>

        <div class="chess-board" role="grid" aria-label="Chess board">
          <button
            v-for="square in squares"
            :key="`${square.row}-${square.col}`"
            class="chess-cell"
            :class="[
              (square.row + square.col) % 2 === 0 ? 'light' : 'dark',
              {
                selected: isSelected(square.row, square.col),
                legal: isLegal(square.row, square.col),
                check: checkedKing && checkedKing.row === square.row && checkedKing.col === square.col,
              },
            ]"
            type="button"
            :aria-label="`${squareName(square.row, square.col)} ${pieceName(match.board[square.row][square.col]) || 'empty'}`"
            @click="choose(square.row, square.col)"
          >
            <span class="chess-coord file" v-if="square.row === 7">{{ 'abcdefgh'[square.col] }}</span>
            <span class="chess-coord rank" v-if="square.col === 0">{{ 8 - square.row }}</span>
            <span v-if="match.board[square.row][square.col]" class="chess-piece" :class="pieceClass(match.board[square.row][square.col])">
              {{ pieceSymbol(match.board[square.row][square.col]) }}
            </span>
            <span v-if="isLegal(square.row, square.col)" class="chess-target"></span>
            <span v-if="lastMove && lastMove.to.row === square.row && lastMove.to.col === square.col" class="chess-last"></span>
          </button>
        </div>

        <div class="chess-legend">
          <span><i class="dot light-dot"></i>浅格</span>
          <span><i class="dot dark-dot"></i>深格</span>
          <span><i class="dot selected-dot"></i>选中</span>
          <span><i class="dot target-dot"></i>可走</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>对局</span><span>GAME</span></div>
          <div class="side-row"><span class="label">模式</span><span class="value">{{ modeLabel }}</span></div>
          <div class="side-row"><span class="label">回合</span><span class="value">{{ match.fullmove }}</span></div>
          <div class="side-row"><span class="label">走子</span><span class="value">{{ match.history.length }}</span></div>
          <div class="side-row"><span class="label">你执</span><span class="value">{{ mode === 'ai' ? '白方' : '双方' }}</span></div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>最近走子</span><span>{{ historyRows.length }} MOVES</span></div>
          <div v-if="!historyRows.length" class="empty-note">棋盘已经摆好。<br />白方先行。</div>
          <ol v-else class="chess-history">
            <li v-for="(move, index) in historyRows" :key="`${move.from.row}-${move.from.col}-${move.to.row}-${move.to.col}-${index}`">
              <span class="history-piece">{{ pieceSymbol(move.piece) }}</span>
              <span class="history-move">{{ squareName(move.from.row, move.from.col) }} → {{ squareName(move.to.row, move.to.col) }}</span>
              <span v-if="move.captured" class="history-capture">吃 {{ pieceName(move.captured) }}</span>
            </li>
          </ol>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>点击棋子查看合法走法，再点目标格落子。支持王车易位、吃过路兵和升变；兵到底线自动升变为后。</p>
          <p>人机模式你执白，AI 执黑。双人模式在同一设备轮流走棋。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '回合', value: String(match.fullmove) },
        { label: '走子', value: String(match.history.length) },
        { label: '模式', value: modeLabel },
      ]"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.chess-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.chess-mode {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--button-bg);
}

.chess-mode button {
  height: 26px;
  padding: 0 9px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.chess-mode button.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.chess-status {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 15px;
  width: min(100%, 520px);
}

.chess-status > div:first-child {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.chess-status strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((22px) * var(--text-scale, 1));
  font-weight: 500;
}

.chess-turn {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  white-space: nowrap;
}

.turn-stone {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid var(--line-strong);
}

.turn-stone.white {
  background: #e8e2d4;
}

.turn-stone.black {
  background: #1b211b;
}

.chess-move-no {
  color: var(--gold);
}

.chess-board {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  grid-template-rows: repeat(8, minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  width: min(100%, 520px);
  aspect-ratio: 1;
  overflow: hidden;
  border: 1px solid rgba(var(--gold-rgb), 0.25);
  border-radius: 8px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.28);
}

.chess-cell {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 0;
  cursor: pointer;
}

.chess-cell.light {
  background: color-mix(in srgb, var(--gold) 28%, var(--panel));
}

.chess-cell.dark {
  background: color-mix(in srgb, var(--jade-deep) 26%, var(--panel));
}

.chess-cell:hover {
  filter: brightness(1.08);
}

.chess-cell.light:hover {
  background: color-mix(in srgb, var(--gold) 38%, var(--panel));
}

.chess-cell.dark:hover {
  background: color-mix(in srgb, var(--jade-deep) 36%, var(--panel));
}

.chess-cell.selected {
  outline: 2px solid var(--gold);
  outline-offset: -2px;
}

.chess-cell.check {
  box-shadow: inset 0 0 0 3px rgba(217, 113, 100, 0.8);
}

.chess-cell.legal::after {
  content: "";
  position: absolute;
  inset: 8%;
  border: 1px solid rgba(var(--gold-rgb), 0.38);
  border-radius: 50%;
  pointer-events: none;
}

.chess-target {
  position: absolute;
  width: 18%;
  height: 18%;
  border-radius: 50%;
  background: var(--gold);
  opacity: 0.65;
}

.chess-last {
  position: absolute;
  inset: 0;
  background: rgba(var(--gold-rgb), 0.12);
  pointer-events: none;
}

.chess-piece {
  position: relative;
  z-index: 1;
  font-family: "Segoe UI Symbol", "Noto Sans Symbols 2", serif;
  font-size: calc((clamp(23px, 4vw, 43px)) * var(--text-scale, 1));
  line-height: 1;
  user-select: none;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.25));
}

.chess-piece.white {
  color: #f3ecdb;
  text-shadow: 0 0 1px #4d4232, 0 1px 2px rgba(0, 0, 0, 0.35);
}

.chess-piece.black {
  color: #20261f;
  text-shadow: 0 0 1px rgba(255, 255, 255, 0.3);
}

.chess-coord {
  position: absolute;
  z-index: 2;
  color: color-mix(in srgb, var(--text) 48%, transparent);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  pointer-events: none;
}

.chess-coord.file {
  right: 3px;
  bottom: 2px;
}

.chess-coord.rank {
  top: 2px;
  left: 3px;
}

.chess-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 11px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.chess-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 2px;
}

.light-dot {
  background: color-mix(in srgb, var(--gold) 28%, var(--panel));
}

.dark-dot {
  background: color-mix(in srgb, var(--jade-deep) 26%, var(--panel));
}

.selected-dot {
  border: 1px solid var(--gold);
  background: transparent;
}

.target-dot {
  border-radius: 50%;
  background: var(--gold);
}

.chess-history {
  margin: 0;
  padding: 0;
  list-style: none;
}

.chess-history li {
  display: grid;
  grid-template-columns: 20px 1fr auto;
  align-items: center;
  gap: 7px;
  padding: 5px 0;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.chess-history li:first-child {
  border-top: 0;
}

.history-piece {
  color: var(--gold);
  font-family: "Segoe UI Symbol", serif;
  font-size: calc((15px) * var(--text-scale, 1));
}

.history-move {
  color: var(--text-soft);
}

.history-capture {
  color: var(--red);
}

@media (max-width: 680px) {
  .chess-status {
    align-items: flex-start;
    flex-direction: column;
    gap: 7px;
  }

  .chess-status strong {
    font-size: calc((18px) * var(--text-scale, 1));
  }

  .chess-board {
    width: 100%;
  }

  .chess-piece {
    font-size: calc((clamp(21px, 8vw, 38px)) * var(--text-scale, 1));
  }

  .chess-coord {
    font-size: calc((6px) * var(--text-scale, 1));
  }
}

@media (orientation: landscape) and (max-height: 500px) {
  .play-layout {
    display: block;
  }

  .play-side {
    display: none;
  }

  .chess-main {
    padding: 8px;
  }

  .chess-status {
    margin-bottom: 4px;
    padding: 0;
  }

  .chess-status .eyebrow {
    display: none;
  }

  .chess-status strong {
    font-size: calc((16px) * var(--text-scale, 1));
    line-height: 1.2;
  }

  .chess-turn {
    font-size: calc((8px) * var(--text-scale, 1));
  }

  .chess-board {
    width: min(100%, calc(100dvh - 178px), 380px);
    margin: 0 auto;
  }
}
</style>
