<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import LanModal from '../components/LanModal.vue'
import { readOnlineInvite } from '../lib/online-invite'
import {
  TIC_LEVELS,
  TIC_O,
  TIC_X,
  checkWin,
  chooseAIMove,
  createBoard,
  isFull,
  playerLabel,
  validMoves,
} from '../games/tictactoe'
import { recordPlay, recordResult } from '../lib/stats'
import { useLan } from '../lib/lan'
import { opponentNameFor } from '../lib/names'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const lan = useLan()
const lanOpen = ref(false)
const inviteRoom = ref('')
const lanActive = ref(false)
const lanRole = ref(null)
const lanSide = ref(TIC_X)
const lanNotice = ref('')
const mode = ref('ai')
const difficulty = ref('normal')
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })

const match = reactive({
  board: createBoard(),
  turn: TIC_X,
  winner: null,
  draw: false,
  thinking: false,
  moves: [],
})

let aiTimer = null
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

const cells = computed(() => Array.from({ length: 9 }, (_, index) => index))
const winCells = computed(() => new Set(match.winner?.line ?? []))
const difficultyLabel = computed(
  () => TIC_LEVELS.find((item) => item.id === difficulty.value)?.label ?? '进阶',
)
const lanSideLabel = computed(() => (lanSide.value === TIC_X ? 'X' : 'O'))
const lanOpponentName = computed(() =>
  lanRole.value === 'host'
    ? opponentNameFor(lan.state.selfName || '房主', lan.state.peers[0]?.name || '对手', true)
    : opponentNameFor(lan.state.selfName || '玩家', lan.state.hostName || '房主', false),
)
const statusText = computed(() => {
  if (match.winner) return `${playerLabel(match.winner.player)} 获胜`
  if (match.draw) return '棋盘已满 · 平局'
  if (match.thinking) return 'AI 正在算棋'
  if (lanActive.value) {
    if (lanRole.value === 'spectator') return `观战中 · ${playerLabel(match.turn)}落子`
    return match.turn === lanSide.value ? '轮到你落子' : `等待${lanOpponentName.value}落子`
  }
  if (mode.value === 'ai') return match.turn === TIC_X ? '轮到你落子' : 'AI 回合'
  return `${playerLabel(match.turn)} 落子`
})

function stopAI() {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
  match.thinking = false
}

function resetMatch({ record = true } = {}) {
  stopAI()
  match.board = createBoard()
  match.turn = TIC_X
  match.winner = null
  match.draw = false
  match.moves = []
  result.value.show = false
  resultRecorded.value = false
  lanNotice.value = ''
  if (record) recordPlay('tictactoe')
}

function snapshot() {
  return {
    board: [...match.board],
    turn: match.turn,
    moves: match.moves.map((move) => ({ ...move })),
    winner: match.winner,
    draw: match.draw,
  }
}

function broadcastStart() {
  lan.send('start', { gameId: 'tictactoe', side: TIC_O, snapshot: snapshot() })
}

function sendSnapshot() {
  if (lanActive.value && lanRole.value === 'host') lan.send('snapshot', { state: snapshot() })
}

function applySnapshot(state) {
  if (!state || !Array.isArray(state.board)) return
  match.board = [...state.board]
  match.turn = state.turn === TIC_O ? TIC_O : TIC_X
  match.moves = Array.isArray(state.moves) ? state.moves.map((move) => ({ ...move })) : []
  match.winner = state.winner ?? null
  match.draw = Boolean(state.draw)
  match.thinking = false
  lanNotice.value = ''
  if (match.winner || match.draw) finishGame(match.winner?.player ?? null)
}

function beginHostedGame() {
  if (!lan.state.peers.length) return
  lanActive.value = true
  lanRole.value = 'host'
  lanSide.value = TIC_X
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: true })
  broadcastStart()
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'tictactoe')) return
  const spectating = Boolean(lan.state.spectator)
  lanActive.value = true
  lanRole.value = spectating ? 'spectator' : 'guest'
  lanSide.value = spectating ? null : payload.side === TIC_X ? TIC_X : TIC_O
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: true })
  if (payload.snapshot) applySnapshot(payload.snapshot)
}

function canLocalPlay() {
  if (match.winner || match.draw || match.thinking) return false
  if (lanActive.value) return lanRole.value !== 'spectator' && match.turn === lanSide.value
  if (mode.value === 'ai') return match.turn === TIC_X
  return true
}

function commitMove(index, { remote = false } = {}) {
  if (match.board[index] !== 0 || match.winner || match.draw) return
  if (lanActive.value && !remote && match.turn !== lanSide.value) return
  const player = match.turn
  match.board[index] = player
  match.moves.push({ index, player })
  sfx('place')
  const win = checkWin(match.board)
  if (win) {
    match.winner = win
    finishGame(win.player)
    sendSnapshot()
    return
  }
  if (isFull(match.board)) {
    match.draw = true
    finishGame(null)
    sendSnapshot()
    return
  }
  match.turn = player === TIC_X ? TIC_O : TIC_X
  sendSnapshot()
  maybeAI()
}

function handleCell(index) {
  if (!canLocalPlay() || match.board[index] !== 0) return
  if (lanActive.value && lanRole.value === 'guest') {
    lan.send('move', { index })
    lanNotice.value = '落子已发送，等待房主确认…'
    sfx('click')
    return
  }
  commitMove(index)
}

function maybeAI() {
  if (lanActive.value || mode.value !== 'ai' || match.turn !== TIC_O || match.winner || match.draw) return
  stopAI()
  match.thinking = true
  aiTimer = setTimeout(() => {
    if (lanActive.value || mode.value !== 'ai' || match.turn !== TIC_O || match.winner || match.draw) return
    const move = chooseAIMove(match.board, TIC_O, difficulty.value)
    match.thinking = false
    if (move !== null) commitMove(move)
  }, difficulty.value === 'hard' ? 280 : 220)
}

function finishGame(player) {
  if (resultRecorded.value) return
  resultRecorded.value = true
  const draw = !player
  const human = lanActive.value
    ? player === lanSide.value
    : mode.value === 'ai'
      ? player === TIC_X
      : player === TIC_X
  const tone = draw ? 'draw' : human ? 'win' : 'loss'
  let title = '棋盘已满 · 平局'
  let subtitle = '三连棋也能下平，再来一局。'
  if (player) {
    title = human ? '三连，你赢了' : `${playerLabel(player)} 三连`
    subtitle = lanActive.value ? `局域网对局 · 你执${lanSideLabel.value}` : mode.value === 'ai' ? `对手：${difficultyLabel.value} AI` : '同屏对弈，胜负已分。'
    if (mode.value === 'ai' || lanActive.value) recordResult('tictactoe', human ? 'win' : 'loss')
  } else if (mode.value === 'ai' || lanActive.value) {
    recordResult('tictactoe', 'draw')
  }
  result.value = { show: true, tone, title, subtitle }
  sfx(draw ? 'tick' : human ? 'win' : 'lose')
}

function startGame() {
  if (lanActive.value) {
    if (lanRole.value === 'host') {
      resetMatch({ record: true })
      broadcastStart()
    } else {
      result.value.show = false
      lanNotice.value = '已请求重开，等待房主确认…'
      lan.send('rematch-request', {})
    }
    return
  }
  resetMatch({ record: true })
}

function setMode(next) {
  if (lanActive.value || mode.value === next) return
  mode.value = next
  startGame()
}

function setDifficulty(next) {
  if (lanActive.value || difficulty.value === next) return
  difficulty.value = next
  startGame()
}

function handleLanMessage({ event, payload }) {
  if (event === 'start') {
    if (payload?.gameId && payload.gameId !== 'tictactoe') return
    if (lanRole.value !== 'host') beginGuestGame(payload)
    return
  }
  if (!lanActive.value) return
  if (lanRole.value === 'guest' || lanRole.value === 'spectator') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    return
  }
  if (event === 'move') {
    const index = Number(payload?.index)
    if (!Number.isInteger(index) || index < 0 || index > 8) return
    if (match.turn !== TIC_O) return
    commitMove(index, { remote: true })
  } else if (event === 'rematch-request') {
    startGame()
  }
}

function handleLanPeer(payload) {
  if (payload.type === 'spectator-joined') {
    if (lanActive.value && lanRole.value === 'host') sendSnapshot()
    return
  }
  if (payload.type === 'joined') {
    if (lanActive.value && lanRole.value === 'host') sendSnapshot()
    return
  }
  if (payload.type !== 'left') return
  if (lanActive.value && lanRole.value === 'host') {
    lanActive.value = false
    lanRole.value = null
    resultRecorded.value = true
    result.value = { show: true, tone: 'draw', title: '对手已离开', subtitle: '连接已断开，可以重新开局。' }
  }
}

function handleLanClosed(reason) {
  if (!lanActive.value && !lanOpen.value) return
  lanActive.value = false
  lanRole.value = null
  lanOpen.value = false
  lanNotice.value = ''
  resultRecorded.value = true
  result.value = { show: true, tone: 'draw', title: '联机已断开', subtitle: reason || '与房主的连接已断开。' }
}

function closeLanModal() {
  lanOpen.value = false
  inviteRoom.value = ''
  if (!lanActive.value && lan.state.mode) lan.leave()
}

async function leaveLan() {
  await lan.leave()
  lanActive.value = false
  lanRole.value = null
  lanOpen.value = false
  lanNotice.value = ''
  mode.value = 'pvp'
  resetMatch({ record: false })
}

onMounted(() => {
  const invite = readOnlineInvite()
  if (invite) {
    inviteRoom.value = invite
    lanOpen.value = true
  }
  offLanMessage = lan.onMessage(handleLanMessage)
  offLanPeer = lan.onPeer(handleLanPeer)
  offLanClosed = lan.onClosed(handleLanClosed)
  resetMatch({ record: true })
})

onBeforeUnmount(() => {
  stopAI()
  offLanMessage?.()
  offLanPeer?.()
  offLanClosed?.()
  if (lan.state.mode) lan.leave()
})
</script>

<template>
  <GameShell :game="props.game" :audience="lan.state.mode === 'host' ? lan.state.spectators : 0" @back="$emit('back')">
    <template #actions>
      <button v-if="!lanActive" class="btn btn-sm" type="button" @click="lanOpen = true">局域网联机</button>
      <button v-else class="btn btn-sm" type="button" @click="leaveLan">断开联机</button>
      <button class="btn btn-sm" type="button" @click="startGame">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main ttt-main">
        <div class="ttt-topline">
          <div class="ttt-turn">
            <span class="ttt-badge" :class="match.turn === TIC_X ? 'x' : 'o'">{{ match.turn === TIC_X ? 'X' : 'O' }}</span>
            <strong>{{ statusText }}</strong>
            <span v-if="lanActive" class="lan-badge">LAN</span>
            <span v-if="match.thinking" class="thinking"><i></i><i></i><i></i></span>
          </div>
          <span class="ttt-meta">{{ match.moves.length }} 手</span>
        </div>

        <div class="ttt-stage">
          <div class="ttt-board">
            <button
              v-for="index in cells"
              :key="index"
              type="button"
              class="ttt-cell"
              :class="{
                x: match.board[index] === TIC_X,
                o: match.board[index] === TIC_O,
                win: winCells.has(index),
              }"
              :disabled="match.board[index] !== 0 || !canLocalPlay()"
              @click="handleCell(index)"
            >
              <span v-if="match.board[index] === TIC_X">X</span>
              <span v-else-if="match.board[index] === TIC_O">O</span>
            </button>
          </div>
        </div>

        <div class="ttt-foot">
          <span v-if="lanNotice" class="lan-notice">{{ lanNotice }}</span>
          <div class="ttt-modes">
            <button type="button" :class="{ active: mode === 'ai' }" :disabled="lanActive" @click="setMode('ai')">人机</button>
            <button type="button" :class="{ active: mode === 'pvp' }" :disabled="lanActive" @click="setMode('pvp')">同屏</button>
            <template v-if="mode === 'ai' && !lanActive">
              <button
                v-for="level in TIC_LEVELS"
                :key="level.id"
                type="button"
                :class="{ active: difficulty === level.id }"
                @click="setDifficulty(level.id)"
              >
                {{ level.label }}
              </button>
            </template>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>井字棋</span><span>TIC TAC TOE</span></div>
          <div class="side-row"><span class="label">模式</span><span class="value">{{ lanActive ? '局域网' : mode === 'ai' ? '人机' : '同屏' }}</span></div>
          <div class="side-row"><span class="label">难度</span><span class="value">{{ mode === 'ai' && !lanActive ? difficultyLabel : '—' }}</span></div>
          <div class="side-row"><span class="label">你的棋子</span><span class="value">{{ lanActive ? lanSideLabel : mode === 'ai' ? 'X' : 'X / O' }}</span></div>
          <div class="side-row"><span class="label">手数</span><span class="value">{{ match.moves.length }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>横、竖、斜先连成三个相同的棋子即获胜。棋盘填满则平局。</p>
          <p>联机时房主执 X 先手，挑战者执 O 后手。</p>
        </div>
      </aside>
    </div>

    <LanModal v-if="lanOpen" :game="props.game" :max-peers="1" :initial-room="inviteRoom" @close="closeLanModal" @start="beginHostedGame" />
    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '手数', value: String(match.moves.length) },
        { label: '模式', value: lanActive ? '局域网' : mode === 'ai' ? '人机' : '同屏' },
      ]"
      @restart="startGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.ttt-main {
  padding: 18px;
}

.ttt-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.ttt-turn {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
}

.ttt-badge {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  font-family: var(--font-display);
  font-size: calc((13px) * var(--text-scale, 1));
}

.ttt-badge.x {
  background: rgba(var(--accent-rgb), 0.12);
  color: #9fe0bc;
}

.ttt-badge.o {
  background: rgba(226, 185, 111, 0.12);
  color: #e1c689;
}

.lan-badge {
  padding: 2px 6px;
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: 4px;
  color: var(--jade);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.ttt-meta {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

.ttt-stage {
  display: flex;
  justify-content: center;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(360px 280px at 50% 0%, rgba(var(--accent-rgb), 0.13), transparent 70%),
    linear-gradient(155deg, #172a24, #0c1812);
  box-shadow: var(--shadow-lg);
}

.ttt-board {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  padding: 12px;
  border: 1px solid rgba(210, 235, 216, 0.13);
  border-radius: 13px;
  background: #142d22;
}

.ttt-cell {
  display: grid;
  place-items: center;
  width: clamp(64px, 8vw, 92px);
  height: clamp(64px, 8vw, 92px);
  border: 1px solid rgba(210, 235, 216, 0.08);
  border-radius: 8px;
  background: #1d3d2d;
  color: #dceade;
  font-family: var(--font-display);
  font-size: calc((clamp(30px, 4vw, 45px)) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.15s;
}

.ttt-cell:not(:disabled):hover {
  background: #28503b;
}

.ttt-cell:disabled {
  cursor: default;
}

.ttt-cell.x {
  color: #9fe0bc;
  text-shadow: 0 0 18px rgba(var(--accent-rgb), 0.35);
}

.ttt-cell.o {
  color: #e1c689;
  text-shadow: 0 0 18px rgba(226, 185, 111, 0.3);
}

.ttt-cell.win {
  border-color: rgba(226, 185, 111, 0.65);
  background: rgba(226, 185, 111, 0.08);
}

.ttt-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 4px 0;
}

.lan-notice {
  color: var(--jade);
  font-size: calc((9px) * var(--text-scale, 1));
}

.ttt-modes {
  display: flex;
  gap: 5px;
  margin-left: auto;
}

.ttt-modes button {
  height: 27px;
  padding: 0 10px;
  border: 1px solid rgba(220, 238, 224, 0.1);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.ttt-modes button.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--jade);
}

.ttt-modes button:disabled {
  opacity: 0.35;
  cursor: default;
}

.thinking {
  display: inline-flex;
  gap: 3px;
}

.thinking i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--jade);
  animation: blink 1s infinite;
}

.thinking i:nth-child(2) { animation-delay: 0.15s; }
.thinking i:nth-child(3) { animation-delay: 0.3s; }

@keyframes blink {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 1; }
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
  .ttt-main {
    padding: 8px;
  }

  .ttt-stage {
    padding: 12px;
  }

  .ttt-cell {
    width: clamp(56px, 22vw, 80px);
    height: clamp(56px, 22vw, 80px);
  }

  .ttt-foot {
    flex-direction: column;
    align-items: flex-start;
  }

  .ttt-modes {
    margin-left: 0;
    flex-wrap: wrap;
  }
}
@media (orientation: landscape) and (max-height: 500px) {
  .play-layout {
    display: block;
  }

  .play-side {
    display: none;
  }

  .play-main {
    padding: 8px;
  }

  .ttt-board {
    width: fit-content;
    margin: 0 auto;
  }

  .ttt-cell {
    width: clamp(48px, 15dvh, 72px);
    height: clamp(48px, 15dvh, 72px);
  }
}
</style>
