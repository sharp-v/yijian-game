<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import LanModal from '../components/LanModal.vue'
import { readOnlineInvite } from '../lib/online-invite'
import {
  CONNECT4_COLS,
  CONNECT4_EMPTY,
  CONNECT4_LEVELS,
  CONNECT4_ONE,
  CONNECT4_ROWS,
  CONNECT4_TWO,
  checkWin,
  chooseAIMove,
  createBoard,
  dropDisc,
  isBoardFull,
  validMoves,
} from '../games/connect4'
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
const lanSide = ref(CONNECT4_ONE)
const lanNotice = ref('')
const difficulty = ref('normal')
const mode = ref('ai')
const hoverCol = ref(-1)
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })

const match = reactive({
  board: createBoard(),
  turn: CONNECT4_ONE,
  winner: null,
  draw: false,
  thinking: false,
  moves: [],
})

let aiTimer = null
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

const difficultyLabel = computed(
  () => CONNECT4_LEVELS.find((item) => item.id === difficulty.value)?.label ?? '进阶',
)
const lanSideLabel = computed(() => (lanSide.value === CONNECT4_ONE ? '黑方' : '白方'))
const lanOpponentName = computed(() =>
  lanRole.value === 'host'
    ? opponentNameFor(lan.state.selfName || '房主', lan.state.peers[0]?.name || '对手', true)
    : opponentNameFor(lan.state.selfName || '玩家', lan.state.hostName || '房主', false),
)
const winCells = computed(() => {
  if (!match.winner) return new Set()
  return new Set(match.winner.line.map(({ row, col }) => `${row}-${col}`))
})
const columns = computed(() => Array.from({ length: CONNECT4_COLS }, (_, index) => index))
const statusText = computed(() => {
  if (match.winner) return `${match.winner.player === CONNECT4_ONE ? '黑方' : '白方'}四子连珠`
  if (match.draw) return '棋盘已满 · 和棋'
  if (match.thinking) return 'AI 正在算棋'
  if (lanActive.value) {
    if (lanRole.value === 'spectator') return `观战中 · ${match.turn === CONNECT4_ONE ? '黑方' : '白方'}落子`
    return match.turn === lanSide.value ? '轮到你落子' : `等待${lanOpponentName.value}落子`
  }
  if (mode.value === 'ai') return match.turn === CONNECT4_ONE ? '轮到你落子' : 'AI 回合'
  return match.turn === CONNECT4_ONE ? '黑方落子' : '白方落子'
})
const lastMove = computed(() => {
  const move = match.moves[match.moves.length - 1]
  if (!move) return '等待落子'
  return `${move.col + 1} 列 · ${move.player === CONNECT4_ONE ? '黑' : '白'}`
})

function stopAI() {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
  match.thinking = false
}

function resetMatch({ record = true } = {}) {
  stopAI()
  match.board = createBoard()
  match.turn = CONNECT4_ONE
  match.winner = null
  match.draw = false
  match.moves = []
  hoverCol.value = -1
  result.value.show = false
  resultRecorded.value = false
  if (record) recordPlay('connect4')
}

function snapshot() {
  return {
    board: match.board.map((row) => row.slice()),
    turn: match.turn,
    moves: match.moves.map((move) => ({ ...move })),
    winner: match.winner ? { player: match.winner.player, line: match.winner.line.map((p) => ({ ...p })) } : null,
    draw: match.draw,
  }
}

function sendSnapshot() {
  if (lanActive.value && lanRole.value === 'host') lan.send('snapshot', { state: snapshot() })
}

function broadcastStart() {
  lan.send('start', { gameId: 'connect4', side: CONNECT4_TWO, snapshot: snapshot() })
}

function applySnapshot(state) {
  if (!state || !Array.isArray(state.board)) return
  match.board = state.board.map((row) => row.slice())
  match.turn = state.turn === CONNECT4_TWO ? CONNECT4_TWO : CONNECT4_ONE
  match.moves = Array.isArray(state.moves) ? state.moves.map((move) => ({ ...move })) : []
  match.winner = state.winner
    ? { player: state.winner.player, line: state.winner.line.map((point) => ({ ...point })) }
    : null
  match.draw = Boolean(state.draw)
  match.thinking = false
  lanNotice.value = ''
  if (match.winner) finishGame(match.winner.player)
  else if (match.draw) finishGame(null)
}

function beginHostedGame() {
  if (!lan.state.peers.length) return
  lanActive.value = true
  lanRole.value = 'host'
  lanSide.value = CONNECT4_ONE
  lanNotice.value = ''
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: true })
  broadcastStart()
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'connect4')) return
  const spectating = Boolean(lan.state.spectator)
  lanActive.value = true
  lanRole.value = spectating ? 'spectator' : 'guest'
  lanSide.value = spectating ? null : payload.side === CONNECT4_ONE ? CONNECT4_ONE : CONNECT4_TWO
  lanNotice.value = ''
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: true })
  if (payload.snapshot) applySnapshot(payload.snapshot)
}

function canLocalPlay() {
  if (match.winner || match.draw || match.thinking) return false
  if (lanActive.value) return lanRole.value !== 'spectator' && match.turn === lanSide.value
  if (mode.value === 'ai') return match.turn === CONNECT4_ONE
  return true
}

function commitDrop(col, { remote = false } = {}) {
  if (match.winner || match.draw) return
  if (lanActive.value && !remote && match.turn !== lanSide.value) return
  const player = match.turn
  const move = dropDisc(match.board, col, player)
  if (!move) return
  match.moves.push({ ...move })
  sfx('place')
  const line = checkWin(match.board, move.row, move.col, player)
  if (line) {
    match.winner = { player, line }
    finishGame(player)
    sendSnapshot()
    return
  }
  if (isBoardFull(match.board)) {
    match.draw = true
    finishGame(null)
    sendSnapshot()
    return
  }
  match.turn = player === CONNECT4_ONE ? CONNECT4_TWO : CONNECT4_ONE
  sendSnapshot()
  maybeAI()
}

function handleColumn(col) {
  if (!canLocalPlay()) return
  if (match.board[0][col] !== CONNECT4_EMPTY) return
  if (lanActive.value && lanRole.value === 'guest') {
    lan.send('move', { col })
    lanNotice.value = '落子已发送，等待房主确认…'
    sfx('click')
    return
  }
  commitDrop(col)
}

function maybeAI() {
  if (lanActive.value || mode.value !== 'ai' || match.turn !== CONNECT4_TWO || match.winner || match.draw) return
  stopAI()
  match.thinking = true
  aiTimer = setTimeout(() => {
    if (lanActive.value || mode.value !== 'ai' || match.turn !== CONNECT4_TWO || match.winner || match.draw) return
    const col = chooseAIMove(match.board, CONNECT4_TWO, difficulty.value)
    match.thinking = false
    if (col !== null) commitDrop(col)
  }, difficulty.value === 'hard' ? 400 : 260)
}

function finishGame(player) {
  if (resultRecorded.value) return
  resultRecorded.value = true
  const draw = !player
  const human = lanActive.value
    ? player === lanSide.value
    : mode.value === 'ai'
      ? player === CONNECT4_ONE
      : player === CONNECT4_ONE
  const tone = draw ? 'draw' : human ? 'win' : 'loss'
  let title = '棋盘已满，和棋'
  let subtitle = '四子棋也能下成平局，再来一局。'
  if (player) {
    const name = player === CONNECT4_ONE ? '黑方' : '白方'
    title = human ? '四子连珠，你赢了' : `${name}四子连珠`
    subtitle = lanActive.value
      ? `局域网对局 · 你执${lanSideLabel.value}`
      : mode.value === 'ai'
        ? human ? `战胜「${difficultyLabel.value}」AI。` : 'AI 连成四子，换条路线试试。'
        : '同屏对弈，胜负已分。'
    if (mode.value === 'ai' || lanActive.value) recordResult('connect4', human ? 'win' : 'loss')
  } else if (mode.value === 'ai' || lanActive.value) {
    recordResult('connect4', 'draw')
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
  maybeAI()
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
    if (payload?.gameId && payload.gameId !== 'connect4') return
    if (lanRole.value !== 'host') beginGuestGame(payload)
    return
  }
  if (!lanActive.value) return
  if (lanRole.value === 'guest' || lanRole.value === 'spectator') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    return
  }
  if (event === 'move') {
    const col = Number(payload?.col)
    if (!Number.isInteger(col) || col < 0 || col >= CONNECT4_COLS) return
    if (match.turn !== CONNECT4_TWO) return
    commitDrop(col, { remote: true })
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
  lanNotice.value = ''
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: false })
}

function handleResultRestart() {
  if (lanActive.value && lanRole.value === 'guest') startGame()
  else startGame()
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
      <section class="play-main">
        <div class="c4-topline">
          <div class="c4-turn">
            <span class="disc-dot" :class="match.turn === CONNECT4_ONE ? 'black' : 'white'"></span>
            <strong>{{ statusText }}</strong>
            <span v-if="lanActive" class="lan-badge">LAN</span>
            <span v-if="match.thinking" class="thinking"><i></i><i></i><i></i></span>
          </div>
          <div class="c4-meta"><span>{{ lastMove }}</span><span>{{ match.moves.length }} 手</span></div>
        </div>

        <div class="c4-stage">
          <div class="c4-board" @mouseleave="hoverCol = -1">
            <div
              v-for="col in columns"
              :key="col"
              class="c4-column"
              :class="{ hovered: hoverCol === col && canLocalPlay() && match.board[0][col] === CONNECT4_EMPTY }"
              @mouseenter="hoverCol = col"
              @click="handleColumn(col)"
            >
              <span class="c4-hover-disc"></span>
              <span
                v-for="row in CONNECT4_ROWS"
                :key="row"
                class="c4-cell"
                :class="{
                  black: match.board[row - 1][col] === CONNECT4_ONE,
                  white: match.board[row - 1][col] === CONNECT4_TWO,
                  win: winCells.has(`${row - 1}-${col}`),
                }"
              >
                <i></i>
              </span>
            </div>
          </div>
        </div>

        <div class="c4-foot">
          <span v-if="lanNotice" class="lan-notice">{{ lanNotice }}</span>
          <div class="c4-modes">
            <button type="button" :class="{ active: mode === 'ai' }" :disabled="lanActive" @click="setMode('ai')">人机</button>
            <button type="button" :class="{ active: mode === 'pvp' }" :disabled="lanActive" @click="setMode('pvp')">同屏</button>
            <template v-if="mode === 'ai' && !lanActive">
              <button
                v-for="level in CONNECT4_LEVELS"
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
          <div class="side-card-title"><span>四子棋</span><span>CONNECT 4</span></div>
          <div class="side-row"><span class="label">黑方</span><span class="value">{{ match.moves.filter((m) => m.player === CONNECT4_ONE).length }} 手</span></div>
          <div class="side-row"><span class="label">白方</span><span class="value">{{ match.moves.filter((m) => m.player === CONNECT4_TWO).length }} 手</span></div>
          <div class="side-row"><span class="label">模式</span><span class="value">{{ lanActive ? '局域网' : mode === 'ai' ? '人机' : '同屏' }}</span></div>
          <div class="side-row"><span class="label">难度</span><span class="value">{{ mode === 'ai' && !lanActive ? difficultyLabel : '—' }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>选择一列落子，棋子会掉到最低的空位。横、竖、斜任意方向先连成四子即获胜。</p>
          <p>联机时房主执黑先手，挑战者执白后手。</p>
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
      @restart="handleResultRestart"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.c4-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.c4-turn {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
}

.c4-turn strong {
  font-weight: 500;
}

.disc-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.disc-dot.black {
  background: #18211b;
  border: 1px solid rgba(216, 235, 220, 0.2);
}

.disc-dot.white {
  background: #eee6d6;
}

.lan-badge {
  padding: 2px 6px;
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: 4px;
  color: var(--jade);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.c4-meta {
  display: flex;
  gap: 12px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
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

.c4-stage {
  display: flex;
  justify-content: center;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(420px 280px at 50% 10%, rgba(143, 184, 216, 0.15), transparent 70%),
    linear-gradient(155deg, #172a24, #0c1812);
  box-shadow: var(--shadow-lg);
}

.c4-board {
  display: flex;
  gap: 7px;
  padding: 13px;
  border: 1px solid rgba(210, 235, 216, 0.13);
  border-radius: 14px;
  background: linear-gradient(155deg, #1d4435, #113022);
  box-shadow: inset 0 0 35px rgba(0, 0, 0, 0.3);
}

.c4-column {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 5px;
  border-radius: 9px;
  cursor: pointer;
  transition: 0.18s;
}

.c4-column.hovered {
  background: rgba(var(--accent-rgb), 0.08);
}

.c4-hover-disc {
  position: absolute;
  top: -6px;
  left: 50%;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.3);
  opacity: 0;
  transform: translateX(-50%);
}

.c4-column.hovered .c4-hover-disc {
  opacity: 1;
}

.c4-cell {
  display: grid;
  place-items: center;
  width: clamp(30px, 4.2vw, 45px);
  height: clamp(30px, 4.2vw, 45px);
  border-radius: 50%;
  background: #0b2119;
  box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.45);
}

.c4-cell i {
  width: 100%;
  height: 100%;
  border-radius: inherit;
}

.c4-cell.black i {
  background: radial-gradient(circle at 35% 30%, #55635a, #18211b 60%, #0b100d);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.4), inset 0 1px 2px rgba(255, 255, 255, 0.12);
}

.c4-cell.white i {
  background: radial-gradient(circle at 35% 30%, #fffaf0, #e3d7c2 62%, #c3b49c);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.3), inset 0 1px 2px rgba(255, 255, 255, 0.55);
}

.c4-cell.win {
  outline: 2px solid rgba(226, 185, 111, 0.8);
  outline-offset: 2px;
}

.c4-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 4px 0;
}

.lan-notice {
  color: var(--jade);
  font-size: calc((9px) * var(--text-scale, 1));
}

.c4-modes {
  display: flex;
  gap: 5px;
  margin-left: auto;
}

.c4-modes button {
  height: 27px;
  padding: 0 10px;
  border: 1px solid rgba(220, 238, 224, 0.1);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.c4-modes button.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--jade);
}

.c4-modes button:disabled {
  opacity: 0.35;
  cursor: default;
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
  .c4-stage {
    padding: 8px;
  }

  .c4-board {
    gap: 3px;
    padding: 6px;
  }

  .c4-column {
    gap: 3px;
    padding: 2px;
  }

  .c4-cell {
    width: clamp(25px, 10vw, 38px);
    height: clamp(25px, 10vw, 38px);
  }

  .c4-foot {
    flex-direction: column;
    align-items: flex-start;
  }

  .c4-modes {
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

  .c4-board {
    width: fit-content;
    margin: 0 auto;
  }

  .c4-cell {
    width: clamp(24px, 5.2dvh, 36px);
    height: clamp(24px, 5.2dvh, 36px);
  }
}
</style>
