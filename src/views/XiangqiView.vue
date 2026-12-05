<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import LanModal from '../components/LanModal.vue'
import { readOnlineInvite } from '../lib/online-invite'
import {
  AI_LEVELS,
  BLACK,
  PIECE_NAMES,
  RED,
  chooseAIMove,
  createInitialBoard,
  evaluatePosition,
  getStatus,
  isInCheck,
  legalMovesFrom,
  makeMove,
  moveToChinese,
  otherSide,
} from '../games/xiangqi'
import { createEndgameBoard, XIANGQI_ENDGAMES } from '../games/xiangqi-endgames'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'
import { useLan } from '../lib/lan'
import { opponentNameFor } from '../lib/names'
import { useOnlineClock } from '../lib/online-clock'
import { normalizeOnlineOptions, onlineOptions } from '../lib/online-options'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const boardRef = ref(null)
const match = reactive({
  board: createInitialBoard(),
  turn: RED,
  mode: 'ai',
  difficulty: 'normal',
  endgameId: XIANGQI_ENDGAMES[0].id,
  selected: null,
  legalMoves: [],
  history: [],
  captured: [],
  check: false,
  thinking: false,
  winner: null,
})
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const lan = useLan()
const lanOpen = ref(false)
const inviteRoom = ref('')
const lanActive = ref(false)
const lanRole = ref(null)
const lanSide = ref(RED)
const lanOpponentName = ref('对手')
const lanNotice = ref('')
const matchOptions = ref(normalizeOnlineOptions(onlineOptions))
const incomingUndo = ref(false)
const undoPending = ref(false)
const undoPlies = ref(2)
const showEval = ref(false)
const mobileSideOpen = ref(false)
const evaluation = computed(() => evaluatePosition(match.board))
const evaluationPercent = computed(() => Math.min(94, Math.max(6, 50 + evaluation.value / 40)))
const evaluationText = computed(() => {
  const score = evaluation.value
  if (Math.abs(score) < 60) return '局面均衡'
  return score > 0 ? `红方领先 ${Math.round(score / 100)}` : `黑方领先 ${Math.round(-score / 100)}`
})
const clock = useOnlineClock({ onTimeout: handleClockTimeout })
let aiTimer = null
let disposed = false
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

const difficultyLabel = computed(
  () => AI_LEVELS.find((level) => level.id === match.difficulty)?.label ?? '进阶',
)

const pieces = computed(() => {
  const list = []
  for (let row = 0; row < match.board.length; row += 1) {
    for (let col = 0; col < match.board[row].length; col += 1) {
      const piece = match.board[row][col]
      if (piece) list.push({ ...piece, row, col, label: PIECE_NAMES[piece.side][piece.type] })
    }
  }
  return list
})

const selectedPiece = computed(() => {
  if (!match.selected) return null
  return match.board[match.selected.row][match.selected.col]
})

const legalSet = computed(() => new Set(match.legalMoves.map((move) => `${move.row},${move.col}`)))

const lastMove = computed(() => match.history[match.history.length - 1] ?? null)

const recentHistory = computed(() => match.history.slice(-9).reverse())

const redCaptured = computed(() => match.captured.filter((piece) => piece.side === RED))
const blackCaptured = computed(() => match.captured.filter((piece) => piece.side === BLACK))

const lanSideLabel = computed(() => (lanSide.value === RED ? '红方' : '黑方'))
const lanRoleLabel = computed(() => (lanRole.value === 'host' ? '房主' : lanRole.value === 'spectator' ? '观战' : '挑战者'))
const lanViewLabel = computed(() => (lanRole.value === 'spectator' ? '观战中' : `你执${lanSideLabel.value}`))
const undoDisabled = computed(
  () =>
    !match.history.length ||
    Boolean(match.winner) ||
    match.thinking ||
    (lanActive.value && (!matchOptions.value.allowUndo || undoPending.value || incomingUndo.value)),
)

const statusText = computed(() => {
  if (match.winner) {
    return match.winner.reason === 'checkmate'
      ? '将死'
      : match.winner.reason === 'stalemate'
        ? '困毙'
        : match.winner.reason === 'resign'
          ? '认输'
          : '超时'
  }
  if (match.thinking) return 'AI 正在推演'
  if (lanActive.value) {
    if (lanRole.value === 'spectator') return `观战中 · ${match.turn === RED ? '红方' : '黑方'}行棋`
    if (match.turn !== lanSide.value) return `等待${lanOpponentName.value}行棋`
    if (match.check) return '你被将军'
    return '轮到你行棋'
  }
  if (match.check) return `${match.turn === RED ? '红方' : '黑方'}被将军`
  return `${match.turn === RED ? '红方' : '黑方'}行棋`
})

const winnerLabel = computed(() => {
  if (!match.winner) return ''
  return match.winner.side === RED ? '红方' : '黑方'
})

function xOf(col) {
  return 50 + col * 100
}

function yOf(row) {
  return 50 + row * 100
}

function stopAI() {
  if (aiTimer) {
    clearTimeout(aiTimer)
    aiTimer = null
  }
  match.thinking = false
}

function startingBoard() {
  if (match.mode === 'endgame') return createEndgameBoard(match.endgameId)
  return createInitialBoard()
}

function resetMatch({ record = true } = {}) {
  stopAI()
  clock.stop()
  incomingUndo.value = false
  undoPending.value = false
  match.board = startingBoard()
  match.turn = RED
  match.selected = null
  match.legalMoves = []
  match.history = []
  match.captured = []
  match.check = false
  match.winner = null
  result.value.show = false
  resultRecorded.value = false
  if (record) recordPlay('xiangqi')
}

function startGame() {
  if (lanActive.value) {
    if (lanRole.value === 'host') {
      resetMatch({ record: true })
      clock.configure(matchOptions.value)
      clock.start('black')
      broadcastStart()
    } else {
      requestRematch()
    }
    return
  }
  clock.stop()
  resetMatch({ record: true })
  nextTick(() => maybeAI())
}

function snapshot() {
  return {
    board: match.board.map((row) =>
      row.map((piece) => (piece ? { id: piece.id, type: piece.type, side: piece.side } : null)),
    ),
    turn: match.turn,
    history: match.history.map((entry) => ({
      from: { ...entry.from },
      to: { ...entry.to },
      piece: { ...entry.piece },
      captured: entry.captured ? { ...entry.captured } : null,
      notation: entry.notation,
      side: entry.side,
    })),
    captured: match.captured.map((piece) => ({ ...piece })),
    check: match.check,
    winner: match.winner ? { ...match.winner } : null,
    options: { ...matchOptions.value },
    clock: clock.snapshot(),
  }
}

function broadcastStart() {
  lan.send('start', {
    gameId: 'xiangqi',
    side: BLACK,
    snapshot: snapshot(),
    options: { ...matchOptions.value },
  })
}

function sendSnapshot() {
  if (lanActive.value && lanRole.value === 'host') {
    lan.send('snapshot', { state: snapshot() })
  }
}

function applySnapshot(state) {
  if (!state || !Array.isArray(state.board)) return
  if (state.options) {
    matchOptions.value = normalizeOnlineOptions(state.options)
    clock.configure(matchOptions.value)
  }
  match.board = state.board.map((row) =>
    row.map((piece) => (piece ? { id: piece.id, type: piece.type, side: piece.side } : null)),
  )
  match.turn = state.turn === BLACK ? BLACK : RED
  match.history = Array.isArray(state.history) ? state.history.map((entry) => ({ ...entry })) : []
  match.captured = Array.isArray(state.captured) ? state.captured.map((piece) => ({ ...piece })) : []
  match.check = Boolean(state.check)
  match.winner = state.winner ? { ...state.winner } : null
  match.selected = null
  match.legalMoves = []
  match.thinking = false
  lanNotice.value = ''
  clock.restore(state.clock)
  if (match.winner) {
    finishGame(match.winner.side, match.winner.reason, { network: true })
  }
}

function beginHostedGame() {
  if (!lan.state.peers.length) return
  matchOptions.value = normalizeOnlineOptions(onlineOptions)
  lanActive.value = true
  lanRole.value = 'host'
  lanSide.value = RED
  lanOpponentName.value = opponentNameFor(lan.state.selfName || '房主', lan.state.peers[0]?.name || '对手', true)
  lanNotice.value = ''
  lanOpen.value = false
  match.mode = 'pvp'
  startGame()
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'xiangqi')) return
  const spectating = Boolean(lan.state.spectator)
  matchOptions.value = normalizeOnlineOptions(payload.options || onlineOptions)
  lanActive.value = true
  lanRole.value = spectating ? 'spectator' : 'guest'
  lanSide.value = spectating ? null : payload.side === RED ? RED : BLACK
  lanOpponentName.value = opponentNameFor(lan.state.selfName || '玩家', lan.state.hostName || '房主', false)
  lanNotice.value = ''
  lanOpen.value = false
  match.mode = 'pvp'
  resetMatch({ record: true })
  clock.configure(matchOptions.value)
  if (payload.snapshot) applySnapshot(payload.snapshot)
}

function requestRematch() {
  if (!lanActive.value || lanRole.value !== 'guest') return
  result.value.show = false
  lanNotice.value = '已请求重开，等待房主确认…'
  lan.send('rematch-request', {})
}

function maybeAI() {
  if (disposed || lanActive.value || !['ai', 'endgame'].includes(match.mode) || match.turn !== BLACK || match.winner) return
  stopAI()
  match.thinking = true
  aiTimer = setTimeout(() => {
    if (disposed || lanActive.value || !['ai', 'endgame'].includes(match.mode) || match.turn !== BLACK || match.winner) return
    const move = chooseAIMove(match.board, BLACK, match.difficulty)
    match.thinking = false
    if (move) applyMove(move.from, move.to)
  }, match.difficulty === 'hard' ? 520 : 380)
}

function selectPiece(row, col) {
  const piece = match.board[row][col]
  if (!piece || piece.side !== match.turn) {
    match.selected = null
    match.legalMoves = []
    return
  }
  match.selected = { row, col }
  match.legalMoves = legalMovesFrom(match.board, row, col)
  sfx('click')
}

function canLocalPlay() {
  if (match.winner || match.thinking) return false
  if (lanActive.value) return lanRole.value !== 'spectator' && match.turn === lanSide.value
  if (match.mode === 'ai' || lanActive.value) return match.turn === RED
  if (match.mode === 'endgame') return match.turn === RED
  return true
}

function onCellClick(row, col) {
  if (!canLocalPlay()) return

  if (match.selected) {
    if (match.selected.row === row && match.selected.col === col) {
      match.selected = null
      match.legalMoves = []
      return
    }
    if (legalSet.value.has(`${row},${col}`)) {
      if (lanActive.value && lanRole.value === 'guest') {
        lan.send('move', {
          from: { row: match.selected.row, col: match.selected.col },
          to: { row, col },
        })
        match.selected = null
        match.legalMoves = []
        lanNotice.value = '走子已发送，等待房主确认…'
        sfx('click')
        return
      }
      applyMove(match.selected, { row, col })
      return
    }
    const clicked = match.board[row][col]
    if (clicked && clicked.side === match.turn) {
      selectPiece(row, col)
    } else {
      match.selected = null
      match.legalMoves = []
    }
    return
  }

  const piece = match.board[row][col]
  if (piece && piece.side === match.turn) selectPiece(row, col)
}

function onBoardClick(event) {
  const board = boardRef.value
  if (!board) return
  const rect = board.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * 900
  const y = ((event.clientY - rect.top) / rect.height) * 1000
  const col = Math.round((x - 50) / 100)
  const row = Math.round((y - 50) / 100)
  if (row < 0 || row > 9 || col < 0 || col > 8) return
  if (Math.hypot(x - (50 + col * 100), y - (50 + row * 100)) > 46) return
  onCellClick(row, col)
}

function applyMove(from, to, { remote = false } = {}) {
  const piece = match.board[from.row]?.[from.col]
  if (!piece) return
  if (lanActive.value && !remote && match.turn !== lanSide.value) return
  const notation = moveToChinese(match.board, from, to)
  const captured = makeMove(match.board, from, to)
  match.history.push({ from, to, piece, captured, notation, side: piece.side })
  if (captured) match.captured.push(captured)
  match.selected = null
  match.legalMoves = []
  sfx(captured ? 'capture' : 'place')

  const next = otherSide(piece.side)
  const status = getStatus(match.board, next)
  match.check = status === 'check' || status === 'checkmate'

  if (status === 'checkmate' || status === 'stalemate') {
    finishGame(piece.side, status)
    sendSnapshot()
    return
  }
  match.turn = next
  clock.switchTurn(next === RED ? 'black' : 'white')
  sendSnapshot()
  maybeAI()
}

function finishGame(side, reason, { network = false, resign = false, timeout = false } = {}) {
  if (resultRecorded.value) return
  resultRecorded.value = true
  clock.stop()
  match.winner = { side, reason }
  const humanWon = lanActive.value ? side === lanSide.value : match.mode === 'pvp' ? true : side === RED
  const reasonText =
    reason === 'checkmate' ? '将死' : reason === 'stalemate' ? '困毙' : resign ? '认输' : timeout ? '超时' : '结束'

  if (match.mode === 'ai' || match.mode === 'endgame' || lanActive.value) {
    recordResult('xiangqi', humanWon ? 'win' : 'loss')
  }
  sfx(humanWon ? 'win' : 'lose')

  let title
  let subtitle
  if (lanActive.value && (resign || timeout)) {
    title = humanWon
      ? resign
        ? '对方认输，你赢了'
        : '对方超时，你赢了'
      : resign
        ? '你已认输'
        : '超时判负'
    subtitle = lanRole.value === 'spectator'
      ? '局域网观战 · 对局已结束'
      : `局域网对局 · 你执${lanSideLabel.value} · ${lanRoleLabel.value}`
  } else if (lanActive.value) {
    title = humanWon
      ? `将死对手，你赢了`
      : `被${side === BLACK ? '黑方' : '红方'}${reasonText}`
    subtitle = lanRole.value === 'spectator'
      ? '局域网观战 · 对局已结束'
      : `局域网对局 · 你执${lanSideLabel.value} · ${lanRoleLabel.value}`
  } else if (match.mode === 'pvp') {
    title = `${side === RED ? '红方' : '黑方'}胜 · ${reasonText}`
    subtitle = '同屏对弈，胜负已分。'
  } else {
    title = humanWon ? '将死对手，你赢了' : `被${side === BLACK ? '黑方' : '红方'}${reasonText}`
    subtitle = reason === 'checkmate' ? '帅/将已无路可走，棋局就此落定。' : '无子可动，困毙判负。'
  }

  result.value = {
    show: true,
    tone: humanWon ? 'win' : 'loss',
    title,
    subtitle,
  }
}

function handleClockTimeout(loser) {
  if (!lanActive.value || lanRole.value !== 'host' || resultRecorded.value) return
  const loserSide = loser === 'black' ? RED : BLACK
  const winner = otherSide(loserSide)
  lan.send('timeout', { winner, loser: loserSide })
  finishGame(winner, 'timeout', { network: true, timeout: true })
}

function resignGame() {
  if (!lanActive.value || lanRole.value === 'spectator' || resultRecorded.value) return
  if (!window.confirm('确定认输吗？本局将直接判负。')) return
  const winner = otherSide(lanSide.value)
  clock.stop()
  if (lanRole.value === 'host') {
    lan.send('resigned', { winner })
    finishGame(winner, 'resign', { network: true, resign: true })
  } else {
    lanNotice.value = '已认输，等待房主确认…'
    lan.send('resign', {})
  }
}

function requestUndo() {
  if (lanRole.value === 'spectator') return
  if (!lanActive.value || !matchOptions.value.allowUndo || undoPending.value || incomingUndo.value) return
  if (!match.history.length || match.winner || match.thinking) return
  undoPending.value = true
  lanNotice.value = '已请求悔棋，等待对方同意…'
  lan.send('undo-request', {})
}

function acceptUndo() {
  if (!incomingUndo.value) return
  incomingUndo.value = false
  if (lanRole.value === 'host') {
    applyHostedUndo()
    lan.send('undo-accepted', {})
  } else {
    lan.send('undo-response', { accept: true })
    lanNotice.value = '已同意悔棋，等待房主同步…'
  }
}

function rejectUndo() {
  if (!incomingUndo.value) return
  incomingUndo.value = false
  if (lanRole.value === 'host') lan.send('undo-rejected', {})
  else lan.send('undo-response', { accept: false })
  lanNotice.value = '已拒绝悔棋'
}

function applyHostedUndo() {
  if (!match.history.length) return
  match.history.pop()
  match.captured = []
  const fresh = startingBoard()
  for (const entry of match.history) {
    const captured = makeMove(fresh, entry.from, entry.to)
    if (captured) match.captured.push(captured)
  }
  match.board = fresh
  const previous = match.history[match.history.length - 1]
  match.turn = previous ? otherSide(previous.side) : RED
  match.selected = null
  match.legalMoves = []
  match.check = isInCheck(match.board, match.turn)
  match.winner = null
  resultRecorded.value = false
  result.value.show = false
  incomingUndo.value = false
  undoPending.value = false
  lanNotice.value = ''
  clock.handleUndo(match.turn === RED ? 'black' : 'white')
  sfx('flip')
  sendSnapshot()
}

function undoAction() {
  if (lanActive.value) requestUndo()
  else undo()
}

function undo() {
  if (lanActive.value || !match.history.length || match.winner || match.thinking) return
  stopAI()
  const removeCount = Math.min(Math.max(1, undoPlies.value), match.history.length)
  match.history.splice(Math.max(0, match.history.length - removeCount), removeCount)
  match.captured = []
  const fresh = startingBoard()
  for (const entry of match.history) {
    const captured = makeMove(fresh, entry.from, entry.to)
    if (captured) match.captured.push(captured)
  }
  match.board = fresh
  const previous = match.history[match.history.length - 1]
  match.turn = previous ? otherSide(previous.side) : RED
  match.selected = null
  match.legalMoves = []
  match.check = isInCheck(match.board, match.turn)
  match.winner = null
  sfx('click')
  maybeAI()
}

function setMode(mode) {
  if (lanActive.value || match.mode === mode) return
  match.mode = mode
  startGame()
}

function setEndgame(id) {
  if (lanActive.value) return
  match.endgameId = id
  match.mode = 'endgame'
  startGame()
}

function setDifficulty(level) {
  if (lanActive.value || match.difficulty === level) return
  match.difficulty = level
  startGame()
}

function handleLanMessage({ peerId, event, payload }) {
  if (event === 'start') {
    if (payload?.gameId && payload.gameId !== 'xiangqi') {
      lanNotice.value = '房主正在玩另一款游戏'
      return
    }
    if (lanRole.value !== 'host') beginGuestGame(payload)
    return
  }
  if (!lanActive.value) return

  if (lanRole.value === 'spectator') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    else if (event === 'resigned') finishGame(payload?.winner === RED ? RED : BLACK, 'resign', { network: true, resign: true })
    else if (event === 'timeout') finishGame(payload?.winner === RED ? RED : BLACK, 'timeout', { network: true, timeout: true })
    return
  }

  if (lanRole.value === 'guest') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    else if (event === 'resigned') {
      finishGame(payload?.winner === RED ? RED : BLACK, 'resign', { network: true, resign: true })
    } else if (event === 'timeout') {
      finishGame(payload?.winner === RED ? RED : BLACK, 'timeout', { network: true, timeout: true })
    } else if (event === 'undo-request') {
      if (resultRecorded.value || match.winner) return
      incomingUndo.value = true
      lanNotice.value = '对方请求悔棋，请选择同意或拒绝'
    } else if (event === 'undo-accepted') {
      incomingUndo.value = false
      undoPending.value = false
      lanNotice.value = '悔棋已生效'
    } else if (event === 'undo-rejected') {
      undoPending.value = false
      lanNotice.value = '对方拒绝了悔棋请求'
    } else if (event === 'rejected') {
      lanNotice.value = payload?.message || '房主没有接受这步棋'
      match.selected = null
      match.legalMoves = []
    }
    return
  }

  if (lanRole.value === 'host') {
    if (event === 'move') {
      const from = payload?.from
      const to = payload?.to
      if (!from || !to) return
      const rows = [from.row, from.col, to.row, to.col].map(Number)
      if (rows.some((value) => !Number.isInteger(value))) return
      const [fromRow, fromCol, toRow, toCol] = rows
      if (fromRow < 0 || fromRow > 9 || toRow < 0 || toRow > 9) return
      if (fromCol < 0 || fromCol > 8 || toCol < 0 || toCol > 8) return
      if (match.turn !== BLACK) return
      const piece = match.board[fromRow]?.[fromCol]
      if (!piece || piece.side !== BLACK) return
      const legal = legalMovesFrom(match.board, fromRow, fromCol).some(
        (move) => move.row === toRow && move.col === toCol,
      )
      if (!legal) {
        lan.send('rejected', { message: '这步棋不合法，请重新选择' }, peerId)
        return
      }
      applyMove({ row: fromRow, col: fromCol }, { row: toRow, col: toCol }, { remote: true })
    } else if (event === 'rematch-request') {
      startGame()
    } else if (event === 'resign') {
      const winner = lanSide.value
      lan.send('resigned', { winner })
      finishGame(winner, 'resign', { network: true, resign: true })
    } else if (event === 'undo-request') {
      if (!matchOptions.value.allowUndo || resultRecorded.value || match.winner) {
        lan.send('undo-rejected', {})
        return
      }
      incomingUndo.value = true
      lanNotice.value = '对方请求悔棋，请选择同意或拒绝'
    } else if (event === 'undo-response') {
      undoPending.value = false
      if (resultRecorded.value) return
      if (payload?.accept) {
        applyHostedUndo()
        lan.send('undo-accepted', {})
      } else {
        lanNotice.value = '对方拒绝了悔棋请求'
      }
    }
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
  if (payload.type !== 'left' || !lanActive.value || lanRole.value !== 'host') return
  clock.stop()
  lanActive.value = false
  lanRole.value = null
  resultRecorded.value = true
  result.value = {
    show: true,
    tone: 'draw',
    title: '对手已离开',
    subtitle: '局域网连接已断开，可以重新开局或返回大厅。',
  }
}

function handleLanClosed(reason) {
  if (!lanActive.value && !lanOpen.value) return
  clock.stop()
  lanActive.value = false
  lanRole.value = null
  lanOpen.value = false
  lanNotice.value = ''
  resultRecorded.value = true
  result.value = {
    show: true,
    tone: 'draw',
    title: '联机已断开',
    subtitle: reason || '与房主的连接已断开。',
  }
}

function closeLanModal() {
  lanOpen.value = false
  inviteRoom.value = ''
  if (!lanActive.value && lan.state.mode) lan.leave()
}

async function leaveLan() {
  clock.stop()
  await lan.leave()
  lanActive.value = false
  lanRole.value = null
  lanSide.value = RED
  lanNotice.value = ''
  lanOpen.value = false
  match.mode = 'pvp'
  resetMatch({ record: false })
}

function handleResultRestart() {
  if (lanActive.value && lanRole.value === 'guest') requestRematch()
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
  recordPlay('xiangqi')
  nextTick(() => maybeAI())
})

onBeforeUnmount(() => {
  disposed = true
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
      <button v-if="!lanActive" class="btn btn-sm" type="button" @click="lanOpen = true">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M4 7.5a4 4 0 0 1 4-4h6v6a4 4 0 0 1-4 4H4v-6Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
          <path d="M7 11h.01M11 7h.01M7.5 7.5 11 11" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
        </svg>
        局域网联机
      </button>
      <button v-else class="btn btn-sm" type="button" @click="leaveLan">断开联机</button>
      <button v-if="lanActive && lanRole !== 'spectator'" class="btn btn-sm danger-soft" type="button" @click="resignGame">认输</button>
      <button class="btn btn-sm mobile-side-toggle" type="button" @click="mobileSideOpen = !mobileSideOpen">
        {{ mobileSideOpen ? '关闭配置' : '配置' }}
      </button>
      <button class="btn btn-sm" type="button" @click="startGame()">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M14.5 6A6 6 0 1 0 15 10M14.5 3v3.2h-3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        重新开局
      </button>
    </template>

    <div class="play-layout">
      <section class="play-main">
        <div class="xq-topline">
          <div class="turn-info">
            <span class="side-dot" :class="match.turn === RED ? 'red' : 'black'"></span>
            <strong>{{ statusText }}</strong>
            <span v-if="lanActive" class="lan-badge">LAN</span>
            <span v-if="match.check && !match.winner" class="check-badge">将军</span>
            <span v-if="match.thinking" class="thinking"><i></i><i></i><i></i></span>
          </div>
          <div class="board-meta">
            <span>第 {{ match.history.length + 1 }} 手</span>
            <span v-if="lastMove">{{ lastMove.side === RED ? '红' : '黑' }} · {{ lastMove.notation }}</span>
          </div>
        </div>

        <div v-if="lanActive && clock.enabled" class="online-clock">
          <span :class="{ active: clock.active === 'black' }">红 {{ clock.blackText }}</span>
          <span class="online-clock-step">本步 {{ clock.moveText }}</span>
          <span :class="{ active: clock.active === 'white' }">黑 {{ clock.whiteText }}</span>
        </div>

        <div v-if="incomingUndo" class="online-request">
          <span>{{ lanOpponentName }} 请求悔棋</span>
          <button type="button" class="request-accept" @click="acceptUndo">同意</button>
          <button type="button" class="request-reject" @click="rejectUndo">拒绝</button>
        </div>

        <div ref="boardRef" class="xq-board" :class="{ 'is-thinking': match.thinking }" @click="onBoardClick">
          <div class="board-grain"></div>
          <svg class="xq-board-svg" viewBox="0 0 900 1000" role="group" aria-label="象棋棋盘">
            <g stroke="rgba(82, 57, 27, 0.62)" stroke-width="2" fill="none">
              <line v-for="row in 10" :key="`h-${row}`" x1="50" :y1="50 + (row - 1) * 100" x2="850" :y2="50 + (row - 1) * 100" />
              <template v-for="col in 9" :key="`v-${col}`">
                <line :x1="50 + (col - 1) * 100" y1="50" :x2="50 + (col - 1) * 100" y2="450" />
                <line :x1="50 + (col - 1) * 100" y1="550" :x2="50 + (col - 1) * 100" y2="950" />
              </template>
              <line x1="50" y1="50" x2="50" y2="950" />
              <line x1="850" y1="50" x2="850" y2="950" />
              <line x1="350" y1="50" x2="550" y2="250" opacity="0.7" />
              <line x1="550" y1="50" x2="350" y2="250" opacity="0.7" />
              <line x1="350" y1="750" x2="550" y2="950" opacity="0.7" />
              <line x1="550" y1="750" x2="350" y2="950" opacity="0.7" />
            </g>
            <g stroke="rgba(82, 57, 27, 0.55)" stroke-width="1.6" fill="none" opacity="0.85">
              <path d="M170 50v16h16M730 50v16h-16M170 950v-16h16M730 950v-16h-16" />
              <path d="M270 250v16h16M630 250v16h-16M270 750v-16h16M630 750v-16h-16" />
            </g>
            <rect x="32" y="32" width="836" height="936" rx="7" fill="none" stroke="rgba(82, 57, 27, 0.26)" stroke-width="2" />
            <text x="280" y="518" fill="rgba(87, 61, 29, 0.52)" font-size="37" font-family="serif" letter-spacing="14" text-anchor="middle">楚 河</text>
            <text x="620" y="518" fill="rgba(87, 61, 29, 0.52)" font-size="37" font-family="serif" letter-spacing="14" text-anchor="middle">汉 界</text>

            <template v-if="lastMove">
              <circle class="xq-last" :cx="xOf(lastMove.from.col)" :cy="yOf(lastMove.from.row)" r="36" />
              <circle class="xq-last destination" :cx="xOf(lastMove.to.col)" :cy="yOf(lastMove.to.row)" r="36" />
            </template>

            <circle
              v-for="move in match.legalMoves"
              :key="`move-${move.row}-${move.col}`"
              class="xq-move"
              :class="{ capture: match.board[move.row][move.col] }"
              :cx="xOf(move.col)"
              :cy="yOf(move.row)"
              :r="match.board[move.row][move.col] ? 35 : 18"
            />

            <g
              v-for="piece in pieces"
              :key="piece.id"
              class="xq-piece"
              :class="[
                piece.side,
                {
                  selected: match.selected && match.selected.row === piece.row && match.selected.col === piece.col,
                  movable: piece.side === match.turn && !match.thinking && !match.winner && (!lanActive || piece.side === lanSide),
                  'in-check': piece.type === 'K' && match.check && piece.side === match.turn,
                },
              ]"
              :transform="`translate(${xOf(piece.col)} ${yOf(piece.row)})`"
              role="button"
              tabindex="0"
              :aria-label="`${piece.side === RED ? '红' : '黑'}${piece.label}`"
              @click.stop="onCellClick(piece.row, piece.col)"
              @keydown.enter.stop="onCellClick(piece.row, piece.col)"
              @keydown.space.prevent.stop="onCellClick(piece.row, piece.col)"
            >
              <circle class="xq-piece-disc" r="42" />
              <text class="xq-piece-text">{{ piece.label }}</text>
            </g>
          </svg>
        </div>

        <div v-if="showEval" class="eval-strip" aria-label="局面评估">
          <span>红</span>
          <div class="eval-track"><i :style="{ width: `${evaluationPercent}%` }"></i></div>
          <span>黑</span>
          <strong>{{ evaluationText }}</strong>
        </div>

        <div class="board-hint">
          <span>{{ selectedPiece ? `已选 ${PIECE_NAMES[selectedPiece.side][selectedPiece.type]}` : lanActive ? '轮到你时点击棋子走子' : '点击棋子查看可行走法' }}</span>
          <span v-if="match.legalMoves.length">{{ match.legalMoves.length }} 个落点</span>
          <span v-else-if="lanActive">联机 · {{ lanViewLabel }}</span>
          <span v-else>红方先行 · 帅将不可照面</span>
        </div>
      </section>

      <aside class="play-side" :class="{ 'mobile-open': mobileSideOpen }">
        <button class="mobile-side-close" type="button" @click="mobileSideOpen = false">关闭</button>
        <div class="side-card">
          <div class="side-card-title"><span>对局设置</span><span>SETTINGS</span></div>

          <div v-if="!lanActive" class="mode-switch">
            <button type="button" :class="{ active: match.mode === 'ai' }" @click="setMode('ai')">人机对战</button>
            <button type="button" :class="{ active: match.mode === 'pvp' }" @click="setMode('pvp')">双人同屏</button>
            <button type="button" :class="{ active: match.mode === 'endgame' }" @click="setMode('endgame')">残局</button>
          </div>

          <div v-if="!lanActive && match.mode === 'endgame'" class="endgame-picker">
            <span class="field-label">选择残局</span>
            <select :value="match.endgameId" @change="setEndgame($event.target.value)">
              <option v-for="item in XIANGQI_ENDGAMES" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
            <p>{{ XIANGQI_ENDGAMES.find((item) => item.id === match.endgameId)?.desc }}</p>
          </div>

          <div v-if="!lanActive && match.mode === 'ai'" class="difficulty">
            <span class="field-label">AI 棋力</span>
            <div class="level-row">
              <button
                v-for="level in AI_LEVELS"
                :key="level.id"
                type="button"
                :class="{ active: match.difficulty === level.id }"
                :title="level.desc"
                @click="setDifficulty(level.id)"
              >
                {{ level.label }}
              </button>
            </div>
          </div>

          <div class="players">
            <div class="player-chip" :class="{ active: match.turn === RED && !match.winner }">
              <span class="player-avatar red-avatar">帅</span>
              <span>
                <span class="player-name">{{ lanActive ? (lanSide === RED ? '你' : lanOpponentName) : match.mode === 'pvp' ? '玩家一' : '你' }}</span>
                <span class="player-sub">红方 · 先行{{ lanActive ? ' · LAN' : '' }}</span>
              </span>
            </div>
            <div class="player-chip" :class="{ active: match.turn === BLACK && !match.winner }">
              <span class="player-avatar black-avatar">将</span>
              <span>
                <span class="player-name">{{ lanActive ? (lanSide === BLACK ? '你' : lanOpponentName) : match.mode === 'pvp' ? '玩家二' : 'AI · ' + difficultyLabel }}</span>
                <span class="player-sub">黑方 · 后行{{ lanActive ? ' · LAN' : '' }}</span>
              </span>
            </div>
          </div>

          <div v-if="lanActive" class="lan-inline">
            <div class="lan-inline-row">
              <span>{{ lanRoleLabel }}</span>
              <span>{{ lanViewLabel }}</span>
              <span class="lan-status"><i></i>已连接</span>
            </div>
            <p v-if="lanNotice" class="lan-inline-note">{{ lanNotice }}</p>
          </div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>局面</span><span>POSITION</span></div>
          <div class="side-row"><span class="label">行棋</span><span class="value">{{ match.turn === RED ? '红方' : '黑方' }}</span></div>
          <div class="side-row"><span class="label">手数</span><span class="value">{{ match.history.length }} 手</span></div>
          <div class="side-row">
            <span class="label">状态</span>
            <span class="value" :class="{ 'danger-text': match.check }">{{ match.winner ? statusText : match.check ? '将军' : '平稳' }}</span>
          </div>
          <div class="capture-block">
            <div class="capture-line">
              <span class="capture-label">红方损失</span>
              <span class="capture-pieces">
                <i v-for="piece in redCaptured" :key="piece.id" class="mini-piece red">{{ PIECE_NAMES.red[piece.type] }}</i>
                <em v-if="!redCaptured.length">—</em>
              </span>
            </div>
            <div class="capture-line">
              <span class="capture-label">黑方损失</span>
              <span class="capture-pieces">
                <i v-for="piece in blackCaptured" :key="piece.id" class="mini-piece black">{{ PIECE_NAMES.black[piece.type] }}</i>
                <em v-if="!blackCaptured.length">—</em>
              </span>
            </div>
          </div>
          <div v-if="lanActive" class="side-row"><span class="label">步时</span><span class="value">{{ matchOptions.moveSeconds ? `${matchOptions.moveSeconds} 秒` : '不限' }}</span></div>
          <div v-if="lanActive" class="side-row"><span class="label">局时</span><span class="value">{{ matchOptions.gameSeconds ? `${matchOptions.gameSeconds / 60} 分钟` : '不限' }}</span></div>
          <div v-if="lanActive" class="side-row"><span class="label">悔棋</span><span class="value">{{ matchOptions.allowUndo ? '需同意' : '不允许' }}</span></div>
          <div class="side-actions">
            <label v-if="!lanActive" class="undo-depth">
              <span>悔棋步数</span>
              <select v-model.number="undoPlies">
                <option :value="1">1 步</option>
                <option :value="2">2 步</option>
                <option :value="3">3 步</option>
                <option :value="4">4 步</option>
                <option :value="6">6 步</option>
              </select>
            </label>
            <button class="btn btn-sm" type="button" :disabled="undoDisabled" @click="undoAction">
              <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M6 5 3 8l3 3M3.5 8H11a4 4 0 0 1 0 8H9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              悔棋
            </button>
            <button class="btn btn-sm primary-soft" type="button" @click="startGame()">重开</button>
            <button class="btn btn-sm" :class="{ 'primary-soft': showEval }" type="button" @click="showEval = !showEval">
              局势
            </button>
          </div>
        </div>

        <div class="side-card history-card">
          <div class="side-card-title"><span>棋谱</span><span>{{ match.history.length }} MOVES</span></div>
          <div v-if="!recentHistory.length" class="empty-note">楚河汉界，静候第一手。</div>
          <ol v-else class="move-list">
            <li v-for="(entry, index) in recentHistory" :key="match.history.length - index">
              <span class="move-no">{{ String(match.history.length - index).padStart(2, '0') }}</span>
              <i class="side-line" :class="entry.side"></i>
              <span class="notation">{{ entry.side === RED ? '红' : '黑' }} {{ entry.notation }}</span>
              <strong v-if="entry.captured">吃 {{ PIECE_NAMES[entry.captured.side][entry.captured.type] }}</strong>
            </li>
          </ol>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '胜方', value: winnerLabel },
        { label: '总手数', value: `${match.history.length} 手` },
        { label: '对局模式', value: lanActive ? `局域网 · ${lanRoleLabel}` : match.mode === 'ai' ? `人机 · ${difficultyLabel}` : match.mode === 'endgame' ? `残局 · ${XIANGQI_ENDGAMES.find((item) => item.id === match.endgameId)?.name}` : '双人同屏' },
      ]"
      @restart="handleResultRestart"
      @home="$emit('back')"
    />

    <LanModal
      v-if="lanOpen"
      :game="props.game"
      :max-peers="1"
      :initial-room="inviteRoom"
      @close="closeLanModal"
      @start="beginHostedGame"
    />
  </GameShell>
</template>

<style scoped>
.xq-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  max-width: 560px;
  margin: 0 auto 13px;
  padding: 0 2px;
}

.online-clock {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  max-width: 560px;
  margin: -4px auto 11px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.018);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: calc((10px) * var(--text-scale, 1));
}

.online-clock span {
  padding: 2px 6px;
  border-radius: 4px;
}

.online-clock span.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.online-clock-step {
  color: var(--gold);
}

.online-request {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
  gap: 7px;
  max-width: 560px;
  margin: 0 auto 11px;
  padding: 7px 10px;
  border: 1px solid rgba(var(--gold-rgb), 0.28);
  border-radius: 7px;
  background: rgba(var(--gold-rgb), 0.06);
  color: #cdbb96;
  font-size: calc((9px) * var(--text-scale, 1));
}

.online-request button {
  height: 26px;
  padding: 0 9px;
  border: 1px solid var(--line-strong);
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.online-request .request-accept {
  border-color: rgba(var(--accent-rgb), 0.4);
  color: var(--jade);
}

.online-request .request-reject {
  color: var(--red);
}

.danger-soft {
  border-color: rgba(207, 99, 91, 0.28);
  color: #d98b82;
}

.danger-soft:hover {
  border-color: rgba(207, 99, 91, 0.5);
  color: #f0a49b;
}

.turn-info {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: calc((11px) * var(--text-scale, 1));
}

.turn-info strong {
  color: var(--text-soft);
  font-weight: 500;
}

.side-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.side-dot.red {
  background: #c35b4e;
  box-shadow: 0 0 10px rgba(195, 91, 78, 0.4);
}

.side-dot.black {
  background: #b9a879;
  box-shadow: 0 0 10px rgba(185, 168, 121, 0.25);
}

.check-badge {
  padding: 2px 6px;
  border: 1px solid rgba(211, 92, 78, 0.45);
  border-radius: 4px;
  background: rgba(211, 92, 78, 0.1);
  color: #e58f83;
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
  animation: check-pulse 1.3s ease-in-out infinite;
}

@keyframes check-pulse {
  0%,
  100% {
    opacity: 0.65;
  }
  50% {
    opacity: 1;
  }
}

.thinking {
  display: inline-flex;
  gap: 3px;
}

.thinking i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--gold);
  animation: blink 1.1s ease-in-out infinite;
}

.thinking i:nth-child(2) {
  animation-delay: 0.15s;
}

.thinking i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes blink {
  0%,
  100% {
    opacity: 0.2;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

.board-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.04em;
}

.board-meta span + span::before {
  content: "·";
  margin-right: 12px;
  color: #435149;
}

.lan-badge {
  padding: 1px 5px;
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: 3px;
  color: var(--jade);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.lan-inline {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed rgba(var(--line-rgb), 0.07);
}

.lan-inline-row {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
}

.lan-inline-row span:first-child {
  color: var(--jade);
}

.lan-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  color: var(--faint);
}

.lan-status i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--jade);
  box-shadow: 0 0 6px rgba(var(--accent-rgb), 0.7);
}

.lan-inline-note {
  margin-top: 6px;
  color: #bda978;
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.6;
}

.xq-board {
  position: relative;
  width: min(100%, 560px);
  aspect-ratio: 9 / 10;
  margin: 0 auto;
  border-radius: 15px;
  background:
    radial-gradient(120% 80% at 30% 10%, rgba(255, 244, 213, 0.26), transparent 55%),
    linear-gradient(145deg, #ddc28f, #cfae74 48%, #b9955d);
  box-shadow:
    0 26px 65px rgba(0, 0, 0, 0.38),
    0 0 0 1px rgba(231, 200, 144, 0.2);
  overflow: hidden;
  touch-action: manipulation;
}

.board-grain {
  position: absolute;
  inset: 0;
  opacity: 0.2;
  background-image:
    repeating-linear-gradient(7deg, transparent 0 12px, rgba(95, 65, 29, 0.15) 12px 13px, transparent 13px 27px),
    repeating-linear-gradient(93deg, transparent 0 31px, rgba(255, 248, 226, 0.2) 31px 32px, transparent 32px 63px);
  pointer-events: none;
}

.xq-board-svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.xq-last {
  fill: none;
  stroke: rgba(117, 73, 24, 0.55);
  stroke-width: 2;
  stroke-dasharray: 5 5;
  pointer-events: none;
}

.xq-last.destination {
  stroke: rgba(48, 109, 77, 0.62);
  fill: rgba(70, 135, 99, 0.06);
}

.xq-move {
  fill: rgba(44, 104, 75, 0.72);
  stroke: rgba(44, 104, 75, 0.13);
  stroke-width: 3;
  pointer-events: none;
  animation: marker-in 0.2s ease;
}

.xq-move.capture {
  fill: transparent;
  stroke: rgba(155, 65, 50, 0.78);
  stroke-width: 2.2;
}

@keyframes marker-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.xq-piece {
  cursor: default;
  transition: opacity 0.18s;
}

.xq-piece-disc {
  fill: #e2cfaa;
  stroke: #4e4a39;
  stroke-width: 4;
  filter: drop-shadow(0 4px 5px rgba(54, 34, 12, 0.35));
  transition: stroke 0.18s, stroke-width 0.18s, filter 0.18s;
}

.xq-piece-text {
  fill: #292a21;
  font-family: var(--font-display);
  font-size: calc(44px * var(--text-scale, 1));
  font-weight: 600;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}

.xq-piece.red .xq-piece-disc {
  fill: #e2cfaa;
  stroke: #a3463a;
}

.xq-piece.red .xq-piece-text {
  fill: #a13c32;
}

.xq-piece.black .xq-piece-disc {
  fill: #ddcba8;
  stroke: #4e4a39;
}

.xq-piece.black .xq-piece-text {
  fill: #292a21;
}

.xq-piece.movable {
  cursor: pointer;
}

.xq-piece.movable:hover .xq-piece-disc {
  stroke: var(--accent);
  stroke-width: 5;
  filter: drop-shadow(0 7px 8px rgba(54, 34, 12, 0.42));
}

.xq-piece.selected .xq-piece-disc {
  stroke: var(--accent);
  stroke-width: 6;
  filter: drop-shadow(0 8px 9px rgba(54, 34, 12, 0.4));
}

.xq-piece:focus-visible .xq-piece-disc {
  stroke: var(--accent);
  stroke-width: 6;
  outline: none;
}

.xq-piece.in-check .xq-piece-disc {
  animation: check-ring 1.15s ease-in-out infinite;
}

@keyframes check-ring {
  0%,
  100% {
    stroke: #c64739;
    stroke-width: 4;
  }
  50% {
    stroke: #c64739;
    stroke-width: 8;
  }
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
  letter-spacing: 0.04em;
}

.mode-switch {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.018);
}

.mode-switch button,
.level-row button {
  height: 29px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.mode-switch button:hover,
.level-row button:hover {
  color: var(--text-soft);
}

.mode-switch button.active,
.level-row button.active {
  background: rgba(var(--gold-rgb), 0.12);
  color: var(--gold);
}

.difficulty {
  margin-top: 14px;
}

.endgame-picker {
  margin-top: 10px;
  padding: 9px 10px;
  border: 1px solid rgba(var(--gold-rgb), 0.18);
  border-radius: 8px;
  background: rgba(var(--gold-rgb), 0.035);
}

.endgame-picker select {
  width: 100%;
  height: 30px;
  margin-top: 5px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-size: calc((10px) * var(--text-scale, 1));
}

.endgame-picker p {
  margin-top: 6px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  line-height: 1.6;
}

.field-label {
  display: block;
  margin-bottom: 7px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.level-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.018);
}

.players {
  margin-top: 13px;
  padding-top: 10px;
  border-top: 1px dashed rgba(var(--line-rgb), 0.07);
}

.players .player-chip {
  padding: 6px 8px;
}

.red-avatar {
  border-color: rgba(195, 91, 78, 0.35);
  color: #cf8175;
}

.black-avatar {
  color: #c8b98f;
}

.capture-block {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(var(--line-rgb), 0.07);
}

.capture-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 25px;
}

.capture-label {
  flex: 0 0 auto;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.capture-pieces {
  display: flex;
  justify-content: flex-end;
  gap: 3px;
  flex-wrap: wrap;
}

.capture-pieces em {
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
  font-style: normal;
}

.mini-piece {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(231, 214, 178, 0.14);
  font-family: var(--font-display);
  font-size: calc((9px) * var(--text-scale, 1));
  font-style: normal;
}

.mini-piece.red {
  color: #d88b7f;
  border: 1px solid rgba(195, 91, 78, 0.3);
}

.mini-piece.black {
  color: #c8b98f;
  border: 1px solid rgba(200, 185, 143, 0.25);
}

.danger-text {
  color: #e58f83 !important;
}

.side-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
  margin-top: 13px;
}

.undo-depth {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.undo-depth select {
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 5px;
  outline: none;
  background: var(--field-bg);
  color: var(--text-soft);
  font-size: calc((9px) * var(--text-scale, 1));
}

.eval-strip {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  max-width: 560px;
  margin: 10px auto 0;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.eval-strip strong {
  color: var(--gold);
  font-weight: 500;
  white-space: nowrap;
}

.eval-track {
  position: relative;
  height: 5px;
  overflow: hidden;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(163, 70, 58, 0.7), rgba(163, 70, 58, 0.24));
}

.eval-track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--jade);
  transition: width 0.35s ease;
}

.primary-soft {
  border-color: rgba(var(--gold-rgb), 0.28);
  background: rgba(var(--gold-rgb), 0.06);
  color: var(--gold);
}

.primary-soft:hover {
  background: rgba(var(--gold-rgb), 0.12);
}

.history-card {
  min-height: 150px;
}

.move-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.move-list li {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 0;
  border-bottom: 1px dashed rgba(var(--line-rgb), 0.05);
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
}

.move-list li:last-child {
  border-bottom: 0;
}

.move-no {
  width: 18px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.side-line {
  width: 2px;
  height: 11px;
  border-radius: 2px;
}

.side-line.red {
  background: #b8584c;
}

.side-line.black {
  background: #a89a72;
}

.notation {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.move-list strong {
  margin-left: auto;
  color: #a8896c;
  font-size: calc((8px) * var(--text-scale, 1));
  font-weight: 400;
  white-space: nowrap;
}

@media (max-width: 840px) {
  .history-card {
    min-height: 0;
  }
}

@media (max-width: 600px), (pointer: coarse) {
  .board-hint span:last-child,
  .board-meta span:first-child {
    display: none;
  }

  .board-meta span + span::before {
    display: none;
  }

  .xq-piece {
    font-size: calc((16px) * var(--text-scale, 1));
  }

  .play-side {
    display: none;
  }

  .play-side.mobile-open {
    position: fixed;
    z-index: 70;
    top: 74px;
    right: 10px;
    bottom: 10px;
    left: 10px;
    display: flex;
    overflow-y: auto;
    padding: 12px;
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    background: rgba(9, 18, 13, 0.96);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(18px);
  }

  .mobile-side-toggle {
    display: inline-flex;
  }

  .mobile-side-close {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 30px;
    margin-left: auto;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 5px;
    background: transparent;
    color: var(--faint);
    font-size: calc((9px) * var(--text-scale, 1));
  }
}

@media (min-width: 601px) and (pointer: fine) {
  .mobile-side-toggle,
  .mobile-side-close {
    display: none;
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

  .xq-board {
    width: min(100%, calc((100dvh - 118px) * 0.9), 420px);
  }
}
</style>
