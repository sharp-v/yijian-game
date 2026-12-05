<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import LanModal from '../components/LanModal.vue'
import { readOnlineInvite } from '../lib/online-invite'
import {
  REVERSI_BLACK,
  REVERSI_LEVELS,
  REVERSI_SIZE,
  REVERSI_WHITE,
  chooseAIMove,
  createBoard,
  getLegalMoves,
  getScore,
  placeDisc,
  playerLabel,
} from '../games/reversi'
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
const lanSide = ref(REVERSI_BLACK)
const lanNotice = ref('')
const mode = ref('ai')
const difficulty = ref('normal')
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const passNotice = ref('')
const lastMove = ref(null)

const match = reactive({
  board: createBoard(),
  turn: REVERSI_BLACK,
  winner: null,
  draw: false,
  thinking: false,
  moves: [],
})

let aiTimer = null
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

const legalMoves = computed(() => getLegalMoves(match.board, match.turn))
const legalSet = computed(() => new Set(legalMoves.value.map((move) => `${move.row}-${move.col}`)))
const score = computed(() => getScore(match.board))
const difficultyLabel = computed(
  () => REVERSI_LEVELS.find((item) => item.id === difficulty.value)?.label ?? '进阶',
)
const lanSideLabel = computed(() => (lanSide.value === REVERSI_BLACK ? '黑方' : '白方'))
const currentName = computed(() => (match.turn === REVERSI_BLACK ? '黑方' : '白方'))
const lanOpponentName = computed(() =>
  lanRole.value === 'host'
    ? opponentNameFor(lan.state.selfName || '房主', lan.state.peers[0]?.name || '对手', true)
    : opponentNameFor(lan.state.selfName || '玩家', lan.state.hostName || '房主', false),
)
const statusText = computed(() => {
  if (match.winner) return `${playerLabel(match.winner)}获胜`
  if (match.draw) return '双方无子可下 · 和棋'
  if (match.thinking) return 'AI 正在算棋'
  if (lanActive.value) {
    if (lanRole.value === 'spectator') return `观战中 · ${currentName.value}落子`
    return match.turn === lanSide.value ? '轮到你落子' : `等待${lanOpponentName.value}落子`
  }
  if (mode.value === 'ai') return match.turn === REVERSI_BLACK ? '轮到你落子' : 'AI 回合'
  return `${currentName.value}落子`
})
const scoreLine = computed(() => `黑 ${score.value.black} : ${score.value.white} 白`)
const ordered = computed(() => Array.from({ length: REVERSI_SIZE }, (_, index) => index))

function stopAI() {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
  match.thinking = false
}

function resetMatch({ record = true } = {}) {
  stopAI()
  match.board = createBoard()
  match.turn = REVERSI_BLACK
  match.winner = null
  match.draw = false
  match.moves = []
  lastMove.value = null
  passNotice.value = ''
  result.value.show = false
  resultRecorded.value = false
  lanNotice.value = ''
  if (record) recordPlay('reversi')
}

function snapshot() {
  return {
    board: match.board.map((row) => row.slice()),
    turn: match.turn,
    moves: match.moves.map((move) => ({ row: move.row, col: move.col, player: move.player })),
    winner: match.winner,
    draw: match.draw,
    passNotice: passNotice.value,
  }
}

function broadcastStart() {
  lan.send('start', { gameId: 'reversi', side: REVERSI_WHITE, snapshot: snapshot() })
}

function sendSnapshot() {
  if (lanActive.value && lanRole.value === 'host') lan.send('snapshot', { state: snapshot() })
}

function applySnapshot(state) {
  if (!state || !Array.isArray(state.board)) return
  match.board = state.board.map((row) => row.slice())
  match.turn = state.turn === REVERSI_WHITE ? REVERSI_WHITE : REVERSI_BLACK
  match.moves = Array.isArray(state.moves) ? state.moves.map((move) => ({ ...move })) : []
  match.winner = state.winner ?? null
  match.draw = Boolean(state.draw)
  match.thinking = false
  passNotice.value = state.passNotice ?? ''
  lastMove.value = match.moves[match.moves.length - 1] ?? null
  lanNotice.value = ''
  if (match.winner || match.draw) finishGame()
}

function beginHostedGame() {
  if (!lan.state.peers.length) return
  lanActive.value = true
  lanRole.value = 'host'
  lanSide.value = REVERSI_BLACK
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: true })
  broadcastStart()
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'reversi')) return
  const spectating = Boolean(lan.state.spectator)
  lanActive.value = true
  lanRole.value = spectating ? 'spectator' : 'guest'
  lanSide.value = spectating ? null : payload.side === REVERSI_BLACK ? REVERSI_BLACK : REVERSI_WHITE
  lanOpen.value = false
  mode.value = 'pvp'
  resetMatch({ record: true })
  if (payload.snapshot) applySnapshot(payload.snapshot)
}

function canLocalPlay() {
  if (match.winner || match.draw || match.thinking) return false
  if (lanActive.value) return lanRole.value !== 'spectator' && match.turn === lanSide.value
  if (mode.value === 'ai') return match.turn === REVERSI_BLACK
  return true
}

function finishGame() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  const counts = score.value
  const blackWins = counts.black > counts.white
  const draw = counts.black === counts.white
  const player = draw ? null : blackWins ? REVERSI_BLACK : REVERSI_WHITE
  match.winner = player
  match.draw = draw
  const human = lanActive.value
    ? player === lanSide.value
    : mode.value === 'ai'
      ? player === REVERSI_BLACK
      : player === REVERSI_BLACK
  const tone = draw ? 'draw' : human ? 'win' : 'loss'
  let title = '双方无子可下 · 和棋'
  let subtitle = `黑 ${counts.black} : ${counts.white} 白`
  if (!draw) {
    title = human ? '你赢了' : `${playerLabel(player)}获胜`
    subtitle = `黑 ${counts.black} : ${counts.white} 白${lanActive.value ? ` · 你执${lanSideLabel.value}` : ''}`
    if (mode.value === 'ai' || lanActive.value) recordResult('reversi', human ? 'win' : 'loss')
  } else if (mode.value === 'ai' || lanActive.value) {
    recordResult('reversi', 'draw')
  }
  result.value = { show: true, tone, title, subtitle }
  sfx(draw ? 'tick' : human ? 'win' : 'lose')
}

function finishIfOver() {
  if (getLegalMoves(match.board, REVERSI_BLACK).length === 0 && getLegalMoves(match.board, REVERSI_WHITE).length === 0) {
    finishGame()
    return true
  }
  return false
}

function commitMove(row, col, { remote = false } = {}) {
  if (match.winner || match.draw) return false
  if (lanActive.value && !remote && match.turn !== lanSide.value) return false
  const player = match.turn
  if (!placeDisc(match.board, row, col, player)) return false
  match.moves.push({ row, col, player })
  lastMove.value = { row, col, player }
  sfx('place')
  const next = player === REVERSI_BLACK ? REVERSI_WHITE : REVERSI_BLACK
  if (finishIfOver()) {
    sendSnapshot()
    return true
  }
  if (getLegalMoves(match.board, next).length) {
    match.turn = next
    passNotice.value = ''
  } else if (getLegalMoves(match.board, player).length) {
    match.turn = player
    passNotice.value = `${playerLabel(next)}无子可下，跳过一手`
  } else {
    finishGame()
    sendSnapshot()
    return true
  }
  sendSnapshot()
  maybeAI()
  return true
}

function handleCell(row, col) {
  if (!canLocalPlay() || !legalSet.value.has(`${row}-${col}`)) return
  if (lanActive.value && lanRole.value === 'guest') {
    lan.send('move', { row, col })
    lanNotice.value = '落子已发送，等待房主确认…'
    sfx('click')
    return
  }
  commitMove(row, col)
}

function maybeAI() {
  if (lanActive.value || mode.value !== 'ai' || match.turn !== REVERSI_WHITE || match.winner || match.draw) return
  stopAI()
  match.thinking = true
  aiTimer = setTimeout(() => {
    if (lanActive.value || mode.value !== 'ai' || match.turn !== REVERSI_WHITE || match.winner || match.draw) return
    const move = chooseAIMove(match.board, REVERSI_WHITE, difficulty.value)
    match.thinking = false
    if (move) {
      commitMove(move.row, move.col)
    } else if (getLegalMoves(match.board, REVERSI_BLACK).length) {
      match.turn = REVERSI_BLACK
      passNotice.value = '白方无子可下，跳过一手'
      sendSnapshot()
    } else {
      finishGame()
    }
  }, difficulty.value === 'hard' ? 500 : 300)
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
    if (payload?.gameId && payload.gameId !== 'reversi') return
    if (lanRole.value !== 'host') beginGuestGame(payload)
    return
  }
  if (!lanActive.value) return
  if (lanRole.value === 'guest' || lanRole.value === 'spectator') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    return
  }
  if (event === 'move') {
    const row = Number(payload?.row)
    const col = Number(payload?.col)
    if (!Number.isInteger(row) || !Number.isInteger(col)) return
    if (match.turn !== REVERSI_WHITE) return
    if (!legalSet.value.has(`${row}-${col}`)) return
    commitMove(row, col, { remote: true })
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

function handleResultRestart() {
  startGame()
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
        <div class="rv-topline">
          <div class="rv-turn">
            <span class="disc-dot" :class="match.turn === REVERSI_BLACK ? 'black' : 'white'"></span>
            <strong>{{ statusText }}</strong>
            <span v-if="lanActive" class="lan-badge">LAN</span>
            <span v-if="match.thinking" class="thinking"><i></i><i></i><i></i></span>
          </div>
          <div class="rv-score">{{ scoreLine }}</div>
        </div>

        <div class="rv-stage">
          <div class="rv-board">
            <template v-for="row in ordered" :key="`r-${row}`">
              <button
                v-for="col in ordered"
                :key="`${row}-${col}`"
                class="rv-cell"
                type="button"
                :class="{
                  black: match.board[row][col] === REVERSI_BLACK,
                  white: match.board[row][col] === REVERSI_WHITE,
                  legal: legalSet.has(`${row}-${col}`),
                  last: lastMove && lastMove.row === row && lastMove.col === col,
                }"
                :disabled="match.board[row][col] !== 0 || !legalSet.has(`${row}-${col}`)"
                @click="handleCell(row, col)"
              >
                <span v-if="match.board[row][col]" class="disc"></span>
                <span v-else-if="legalSet.has(`${row}-${col}`)" class="legal-dot"></span>
              </button>
            </template>
          </div>
        </div>

        <div class="rv-foot">
          <span v-if="lanNotice" class="lan-notice">{{ lanNotice }}</span>
          <span v-else-if="passNotice" class="pass-notice">{{ passNotice }}</span>
          <div class="rv-modes">
            <button type="button" :class="{ active: mode === 'ai' }" :disabled="lanActive" @click="setMode('ai')">人机</button>
            <button type="button" :class="{ active: mode === 'pvp' }" :disabled="lanActive" @click="setMode('pvp')">同屏</button>
            <template v-if="mode === 'ai' && !lanActive">
              <button
                v-for="level in REVERSI_LEVELS"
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
          <div class="side-card-title"><span>黑白棋</span><span>REVERSI</span></div>
          <div class="side-row"><span class="label">黑方</span><span class="value">{{ score.black }} 子</span></div>
          <div class="side-row"><span class="label">白方</span><span class="value">{{ score.white }} 子</span></div>
          <div class="side-row"><span class="label">可落子</span><span class="value">{{ legalMoves.length }} 处</span></div>
          <div class="side-row"><span class="label">手数</span><span class="value">{{ match.moves.length }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>在合法位置落子，夹住的对方棋子会翻成自己的颜色。双方都无子可下时结束，子多者胜。</p>
          <p>角上是好位置，边缘次之；不要把角旁边的位置轻易送给对手。</p>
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
        { label: '黑方', value: `${score.black} 子` },
        { label: '白方', value: `${score.white} 子` },
        { label: '手数', value: String(match.moves.length) },
      ]"
      @restart="handleResultRestart"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.rv-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.rv-turn {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
}

.rv-turn strong {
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

.rv-score {
  color: var(--faint);
  font-family: var(--font-mono);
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

.rv-stage {
  display: flex;
  justify-content: center;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background:
    radial-gradient(420px 300px at 50% 0%, rgba(182, 164, 224, 0.14), transparent 70%),
    linear-gradient(155deg, #172a24, #0c1812);
  box-shadow: var(--shadow-lg);
}

.rv-board {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 2px;
  padding: 9px;
  border: 1px solid rgba(210, 235, 216, 0.13);
  border-radius: 12px;
  background: #142d22;
  box-shadow: inset 0 0 35px rgba(0, 0, 0, 0.28);
}

.rv-cell {
  position: relative;
  display: grid;
  place-items: center;
  width: clamp(32px, 4.5vw, 49px);
  height: clamp(32px, 4.5vw, 49px);
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: #2e654c;
  cursor: pointer;
  transition: background 0.15s;
}

.rv-cell:not(:disabled):hover {
  background: #39785a;
}

.rv-cell:disabled {
  cursor: default;
}

.rv-cell.black,
.rv-cell.white {
  background: #2e654c;
}

.disc {
  width: 78%;
  height: 78%;
  border-radius: 50%;
  animation: pop 0.16s ease-out;
}

.rv-cell.black .disc {
  background: radial-gradient(circle at 35% 30%, #59675d, #18211b 62%, #0a0f0c);
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.4);
}

.rv-cell.white .disc {
  background: radial-gradient(circle at 35% 30%, #fffaf0, #e5d9c4 62%, #c8b89e);
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.3);
}

.rv-cell.legal {
  background: #356f54;
}

.legal-dot {
  width: 17%;
  height: 17%;
  border-radius: 50%;
  background: rgba(232, 224, 205, 0.5);
}

.rv-cell.last {
  outline: 1px solid rgba(226, 185, 111, 0.75);
  outline-offset: -1px;
}

@keyframes pop {
  from { transform: scale(0.55); opacity: 0.4; }
  to { transform: scale(1); opacity: 1; }
}

.rv-foot {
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

.pass-notice {
  color: #d9bd84;
  font-size: calc((9px) * var(--text-scale, 1));
}

.rv-modes {
  display: flex;
  gap: 5px;
  margin-left: auto;
}

.rv-modes button {
  height: 27px;
  padding: 0 10px;
  border: 1px solid rgba(220, 238, 224, 0.1);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.rv-modes button.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--jade);
}

.rv-modes button:disabled {
  opacity: 0.35;
  cursor: default;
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
  .rv-stage {
    padding: 8px;
  }

  .rv-board {
    gap: 1px;
    padding: 5px;
  }

  .rv-cell {
    width: clamp(27px, 10vw, 40px);
    height: clamp(27px, 10vw, 40px);
  }

  .rv-foot {
    flex-direction: column;
    align-items: flex-start;
  }

  .rv-modes {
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

  .rv-board {
    width: fit-content;
    margin: 0 auto;
  }

  .rv-cell {
    width: clamp(26px, 6.4dvh, 40px);
    height: clamp(26px, 6.4dvh, 40px);
  }
}
</style>
