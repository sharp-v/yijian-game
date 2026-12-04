<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  DIRECTIONS,
  canMove,
  cloneBoard,
  createGame,
  maxTile,
  move as moveBoard,
} from '../games/game2048'
import { recordPlay, recordResult, updateBest } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.2048.best.v1'
const board = ref(createGame().board)
const score = ref(0)
const best = ref(Number(localStorage.getItem(BEST_KEY) || 0))
const moves = ref(0)
const won = ref(false)
const keepPlaying = ref(false)
const gameOver = ref(false)
const previous = ref(null)
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })

const topTile = computed(() => maxTile(board.value))

const resultLines = computed(() => [
  { label: '本局得分', value: String(score.value) },
  { label: '最高方块', value: String(topTile.value) },
  { label: '移动步数', value: String(moves.value) },
])

function persistBest() {
  if (score.value > best.value) {
    best.value = score.value
    localStorage.setItem(BEST_KEY, String(best.value))
    updateBest('game2048', best.value)
  }
}

function startGame({ record = true } = {}) {
  const fresh = createGame()
  board.value = fresh.board
  score.value = 0
  moves.value = 0
  won.value = false
  keepPlaying.value = false
  gameOver.value = false
  previous.value = null
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  if (record) recordPlay('game2048')
  sfx('click')
}

function continueGame() {
  result.value.show = false
  keepPlaying.value = true
  sfx('click')
}

function showWin() {
  won.value = true
  if (resultRecorded.value) return
  resultRecorded.value = true
  recordResult('game2048', 'win', { best: best.value })
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '2048，达成了',
    subtitle: '数字终于合到了 2048。还想看看更高处吗？',
  }
}

function showGameOver() {
  gameOver.value = true
  if (!resultRecorded.value) {
    resultRecorded.value = true
    recordResult('game2048', 'loss')
    sfx('lose')
  } else {
    sfx('lose')
  }
  result.value = {
    show: true,
    tone: 'loss',
    title: '没有可移动的方块了',
    subtitle: '这一步走得很远，换个方向再试试。',
  }
}

function doMove(direction) {
  if (result.value.show) return
  if (gameOver.value) return
  const snapshot = { board: cloneBoard(board.value), score: score.value, moves: moves.value, won: won.value }
  const outcome = moveBoard(board.value, direction)
  if (!outcome.moved) return

  previous.value = snapshot
  board.value = outcome.board
  score.value += outcome.gained
  moves.value += 1
  if (outcome.gained > 0) sfx('place')
  else sfx('click')
  persistBest()

  if (!won.value && maxTile(board.value) >= 2048) {
    showWin()
    return
  }
  if (!canMove(board.value)) {
    showGameOver()
  }
}

function undo() {
  if (!previous.value || result.value.show) return
  board.value = cloneBoard(previous.value.board)
  score.value = previous.value.score
  moves.value = previous.value.moves
  won.value = previous.value.won
  previous.value = null
  gameOver.value = false
  sfx('click')
}

function handleKeydown(event) {
  const direction = DIRECTIONS[event.key]
  if (!direction) return
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
  if (document.querySelector('.modal-mask') || result.value.show) return
  event.preventDefault()
  doMove(direction)
}

let touchStart = null

function onTouchStart(event) {
  const touch = event.changedTouches[0]
  touchStart = { x: touch.clientX, y: touch.clientY }
}

function onTouchEnd(event) {
  if (!touchStart) return
  const touch = event.changedTouches[0]
  const dx = touch.clientX - touchStart.x
  const dy = touch.clientY - touchStart.y
  touchStart = null
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return
  if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left')
  else doMove(dy > 0 ? 'down' : 'up')
}

function tileClass(value) {
  if (value >= 2048) return 'tile-super'
  return `tile-${value}`
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  recordPlay('game2048')
  persistBest()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="startGame()">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M14.5 6A6 6 0 1 0 15 10M14.5 3v3.2h-3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        重新开局
      </button>
    </template>

    <div class="play-layout">
      <section class="play-main">
        <div class="score-row">
          <div class="score-box">
            <span>得分</span>
            <strong>{{ score }}</strong>
          </div>
          <div class="score-box best">
            <span>最高</span>
            <strong>{{ best }}</strong>
          </div>
          <div class="score-spacer"></div>
          <div class="board-actions">
            <button class="btn btn-sm" type="button" :disabled="!previous || result.show" @click="undo">撤销</button>
            <button class="btn btn-sm primary-soft" type="button" @click="startGame()">新游戏</button>
          </div>
        </div>

        <div class="board-2048" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
          <div v-for="(value, index) in board.flat()" :key="index" class="cell" :class="{ filled: value }">
            <div v-if="value" class="tile" :class="tileClass(value)" :data-value="value">
              {{ value }}
            </div>
          </div>
        </div>

        <div class="board-hint">
          <span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> 或滑动</span>
          <span>相同数字合并 · 目标 2048</span>
          <span>{{ moves }} 步</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>本局</span><span>GAME</span></div>
          <div class="side-row"><span class="label">得分</span><span class="value">{{ score }}</span></div>
          <div class="side-row"><span class="label">最高分</span><span class="value">{{ best }}</span></div>
          <div class="side-row"><span class="label">最大方块</span><span class="value">{{ topTile }}</span></div>
          <div class="side-row"><span class="label">移动步数</span><span class="value">{{ moves }}</span></div>
          <div class="side-actions">
            <button class="btn btn-sm" type="button" :disabled="!previous || result.show" @click="undo">撤销一步</button>
            <button class="btn btn-sm primary-soft" type="button" @click="startGame()">重新开始</button>
          </div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>小提示</span><span>TIPS</span></div>
          <p class="tip">把最大的数字固定在一个角落，尽量不要让大数字散落在棋盘中央。</p>
          <p class="tip">每次移动都会生成一个新方块，提前给下一步留出空位。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="resultLines"
      :primary-label="result.tone === 'win' ? '继续挑战' : '再来一局'"
      @restart="result.tone === 'win' ? continueGame() : startGame()"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.score-row {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 560px;
  margin: 0 auto 14px;
}

.score-box {
  display: flex;
  flex-direction: column;
  min-width: 86px;
  padding: 7px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.025);
}

.score-box span {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.score-box strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((19px) * var(--text-scale, 1));
  font-weight: 400;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.score-box.best strong {
  color: var(--gold);
}

.score-spacer {
  flex: 1;
}

.board-actions {
  display: flex;
  gap: 6px;
}

.board-2048 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: clamp(7px, 1.6vw, 12px);
  width: min(100%, 560px);
  margin: 0 auto;
  padding: clamp(9px, 1.6vw, 14px);
  border-radius: 16px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.035), transparent 45%),
    #18231c;
  box-shadow:
    inset 0 0 0 1px rgba(var(--line-rgb), 0.07),
    0 24px 60px rgba(0, 0, 0, 0.32);
  touch-action: none;
  user-select: none;
}

.cell {
  position: relative;
  aspect-ratio: 1;
  border-radius: clamp(7px, 1.3vw, 10px);
  background: rgba(255, 255, 255, 0.035);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.025);
}

.tile {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border-radius: inherit;
  color: #302718;
  font-family: "Georgia", var(--font-sans);
  font-size: calc((clamp(22px, 4.5vw, 40px)) * var(--text-scale, 1));
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.04em;
  box-shadow:
    0 4px 9px rgba(0, 0, 0, 0.24),
    inset 0 0 0 1px rgba(255, 255, 255, 0.4);
  animation: tile-in 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes tile-in {
  from {
    opacity: 0.2;
    transform: scale(0.86);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.tile-2 {
  background: linear-gradient(145deg, #f0e8d9, #dfd3bf);
}

.tile-4 {
  background: linear-gradient(145deg, #f2e4c8, #e2cda3);
}

.tile-8 {
  background: linear-gradient(145deg, #ecc58b, #dca963);
  color: #392614;
}

.tile-16 {
  background: linear-gradient(145deg, #e9ae71, #d98b4f);
  color: #fff5e9;
}

.tile-32 {
  background: linear-gradient(145deg, #e58b6f, #d36b53);
  color: #fff5ed;
}

.tile-64 {
  background: linear-gradient(145deg, #df705e, #bf4f40);
  color: #fff6ef;
}

.tile-128 {
  background: linear-gradient(145deg, #dcc27c, #c3a256);
  color: #35260d;
  font-size: calc((clamp(19px, 3.8vw, 33px)) * var(--text-scale, 1));
  box-shadow:
    0 0 22px rgba(var(--gold-rgb), 0.16),
    0 4px 10px rgba(0, 0, 0, 0.24),
    inset 0 0 0 1px rgba(255, 255, 255, 0.4);
}

.tile-256 {
  background: linear-gradient(145deg, #d8b76c, #b99343);
  color: #2c210d;
  font-size: calc((clamp(19px, 3.8vw, 33px)) * var(--text-scale, 1));
  box-shadow:
    0 0 26px rgba(var(--gold-rgb), 0.2),
    0 4px 10px rgba(0, 0, 0, 0.24),
    inset 0 0 0 1px rgba(255, 255, 255, 0.42);
}

.tile-512 {
  background: linear-gradient(145deg, #d4ac55, #ae832f);
  color: #251b08;
  font-size: calc((clamp(18px, 3.5vw, 31px)) * var(--text-scale, 1));
  box-shadow:
    0 0 30px rgba(var(--gold-rgb), 0.24),
    0 4px 10px rgba(0, 0, 0, 0.24),
    inset 0 0 0 1px rgba(255, 255, 255, 0.42);
}

.tile-1024 {
  background: linear-gradient(145deg, #d6b15e, #a77b24);
  color: #fff7e4;
  font-size: calc((clamp(16px, 3.1vw, 27px)) * var(--text-scale, 1));
  box-shadow:
    0 0 34px rgba(230, 191, 108, 0.3),
    0 4px 11px rgba(0, 0, 0, 0.26),
    inset 0 0 0 1px rgba(255, 255, 255, 0.45);
}

.tile-super {
  background: linear-gradient(145deg, #9fe3bf, #51b88c);
  color: #08251a;
  font-size: calc((clamp(15px, 2.8vw, 25px)) * var(--text-scale, 1));
  box-shadow:
    0 0 40px rgba(var(--accent-rgb), 0.36),
    0 4px 12px rgba(0, 0, 0, 0.25),
    inset 0 0 0 1px rgba(255, 255, 255, 0.55);
}

.board-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 560px;
  margin: 13px auto 0;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

kbd {
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  margin-right: 2px;
  padding: 0 3px;
  border: 1px solid rgba(var(--line-rgb), 0.12);
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.primary-soft {
  border-color: rgba(232, 192, 122, 0.28);
  background: rgba(232, 192, 122, 0.06);
  color: var(--gold);
}

.primary-soft:hover {
  background: rgba(232, 192, 122, 0.12);
}

.side-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
  margin-top: 13px;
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
  .score-box {
    min-width: 70px;
    padding: 5px 9px;
  }

  .score-box strong {
    font-size: calc((16px) * var(--text-scale, 1));
  }

  .board-actions .btn {
    padding: 0 9px;
  }

  .board-2048 {
    gap: 7px;
    padding: 8px;
  }

  .board-hint span:nth-child(2) {
    display: none;
  }
}
</style>
