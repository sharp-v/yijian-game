<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import LanModal from '../components/LanModal.vue'
import { readOnlineInvite } from '../lib/online-invite'
import {
  AI_LEVELS,
  BLACK,
  BOARD_SIZE,
  EMPTY,
  WHITE,
  checkWin,
  chooseAIMove,
  createBoard,
  forbiddenPoints,
  isBoardFull,
  isForbiddenMove,
} from '../games/gomoku'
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

const COLUMNS = 'ABCDEFGHJKLMNOP'
const canvasRef = ref(null)
const stageRef = ref(null)

const match = reactive({
  board: createBoard(),
  turn: BLACK,
  mode: 'ai',
  difficulty: 'normal',
  winner: null,
  draw: false,
  thinking: false,
  moves: [],
})

const hover = ref(null)
const boardNotice = ref('')
const mobileSideOpen = ref(false)
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })

const lan = useLan()
const lanOpen = ref(false)
const inviteRoom = ref('')
const lanActive = ref(false)
const lanRole = ref(null)
const lanSide = ref(BLACK)
const lanOpponentName = ref('对手')
const lanNotice = ref('')
const matchOptions = ref(normalizeOnlineOptions(onlineOptions))
const incomingUndo = ref(false)
const undoPending = ref(false)
const clock = useOnlineClock({ onTimeout: handleClockTimeout })

let aiTimer = null
let resizeObserver = null
let boardPx = 560
let padding = 36
let cell = 35
let disposed = false
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

const difficultyLabel = computed(
  () => AI_LEVELS.find((level) => level.id === match.difficulty)?.label ?? '进阶',
)

const lastMoveLabel = computed(() => {
  const move = match.moves[match.moves.length - 1]
  if (!move) return '等待落子'
  return `${COLUMNS[move.col]}${BOARD_SIZE - move.row}`
})

const recentMoves = computed(() => match.moves.slice(-8).reverse())

const forbidden = computed(() => {
  if (match.winner || match.draw || match.turn !== BLACK) return new Map()
  return forbiddenPoints(match.board, BLACK)
})

const lanSideLabel = computed(() => (lanSide.value === BLACK ? '黑棋' : '白棋'))
const lanRoleLabel = computed(() => (lanRole.value === 'host' ? '房主' : lanRole.value === 'spectator' ? '观战' : '挑战者'))
const lanViewLabel = computed(() => (lanRole.value === 'spectator' ? '观战中' : `你执${lanSideLabel.value}`))
const undoDisabled = computed(
  () =>
    !match.moves.length ||
    Boolean(match.winner) ||
    match.draw ||
    (lanActive.value && (!matchOptions.value.allowUndo || undoPending.value || incomingUndo.value)),
)

const statusText = computed(() => {
  if (match.winner) return '对局结束'
  if (match.draw) return '棋盘已满 · 和棋'
  if (match.thinking) return 'AI 正在算棋'
  if (lanActive.value) {
    if (lanRole.value === 'spectator') {
      return `观战中 · ${match.turn === BLACK ? '黑方' : '白方'}行棋`
    }
    return match.turn === lanSide.value ? '轮到你落子' : `等待${lanOpponentName.value}落子`
  }
  if (match.mode === 'ai') return match.turn === BLACK ? '轮到你落子' : 'AI 回合'
  return match.turn === BLACK ? '黑方落子' : '白方落子'
})

function stopAI() {
  if (aiTimer) {
    clearTimeout(aiTimer)
    aiTimer = null
  }
  match.thinking = false
}

function resetMatch({ record = true } = {}) {
  stopAI()
  clock.stop()
  incomingUndo.value = false
  undoPending.value = false
  match.board = createBoard()
  match.turn = BLACK
  match.winner = null
  match.draw = false
  match.moves = []
  hover.value = null
  boardNotice.value = ''
  result.value.show = false
  resultRecorded.value = false
  if (record) recordPlay('gomoku')
  nextTick(draw)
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
  maybeAI()
}

function snapshot() {
  return {
    board: match.board.map((row) => row.slice()),
    turn: match.turn,
    moves: match.moves.map((move) => ({ ...move })),
    winner: match.winner
      ? { player: match.winner.player, line: match.winner.line.map((point) => ({ ...point })) }
      : null,
    draw: match.draw,
    options: { ...matchOptions.value },
    clock: clock.snapshot(),
  }
}

function broadcastStart() {
  lan.send('start', {
    gameId: 'gomoku',
    side: WHITE,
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
  match.board = state.board.map((row) => row.slice())
  match.turn = state.turn === WHITE ? WHITE : BLACK
  match.moves = Array.isArray(state.moves) ? state.moves.map((move) => ({ ...move })) : []
  match.winner = state.winner
    ? { player: state.winner.player, line: state.winner.line.map((point) => ({ ...point })) }
    : null
  match.draw = Boolean(state.draw)
  match.thinking = false
  lanNotice.value = ''
  clock.restore(state.clock)
  draw()
  if (match.winner) finishGame(match.winner.player, { network: true })
  else if (match.draw) finishGame(null, { network: true })
}

function beginHostedGame() {
  if (!lan.state.peers.length) return
  matchOptions.value = normalizeOnlineOptions(onlineOptions)
  lanActive.value = true
  lanRole.value = 'host'
  lanSide.value = BLACK
  lanOpponentName.value = opponentNameFor(lan.state.selfName || '房主', lan.state.peers[0]?.name || '对手', true)
  lanNotice.value = ''
  lanOpen.value = false
  match.mode = 'pvp'
  startGame()
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'gomoku')) return
  const spectating = Boolean(lan.state.spectator)
  matchOptions.value = normalizeOnlineOptions(payload.options || onlineOptions)
  lanActive.value = true
  lanRole.value = spectating ? 'spectator' : 'guest'
  lanSide.value = spectating ? null : payload.side === BLACK ? BLACK : WHITE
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
  if (disposed || lanActive.value || match.mode !== 'ai' || match.turn !== WHITE || match.winner || match.draw) return
  stopAI()
  match.thinking = true
  aiTimer = setTimeout(() => {
    if (disposed || lanActive.value || match.mode !== 'ai' || match.turn !== WHITE || match.winner || match.draw) return
    const move = chooseAIMove(match.board, WHITE, match.difficulty)
    match.thinking = false
    if (move) commitMove(move.row, move.col)
  }, match.difficulty === 'master' ? 720 : match.difficulty === 'hard' ? 480 : 360)
}

function commitMove(row, col, { remote = false } = {}) {
  if (match.winner || match.draw || match.board[row][col] !== EMPTY) return
  if (lanActive.value && !remote && match.turn !== lanSide.value) return
  const player = match.turn
  if (player === BLACK && isForbiddenMove(match.board, row, col, BLACK)) {
    boardNotice.value = '黑棋禁手：长连、四四或三三不能落子'
    draw()
    return
  }
  boardNotice.value = ''
  match.board[row][col] = player
  match.moves.push({ row, col, player })
  sfx('place')

  const line = checkWin(match.board, row, col, player)
  if (line) {
    match.winner = { player, line }
    finishGame(player)
    draw()
    sendSnapshot()
    return
  }
  if (isBoardFull(match.board)) {
    match.draw = true
    finishGame(null)
    draw()
    sendSnapshot()
    return
  }

  match.turn = player === BLACK ? WHITE : BLACK
  clock.switchTurn(match.turn === BLACK ? 'black' : 'white')
  draw()
  sendSnapshot()
  maybeAI()
}

function finishGame(player, { network = false, resign = false, timeout = false } = {}) {
  if (resultRecorded.value) return
  resultRecorded.value = true
  clock.stop()
  let tone = 'draw'
  let title = '棋盘已满，和棋'
  let subtitle = '势均力敌，再来一局分个高下。'

  if (player) {
    const humanWon = lanActive.value
      ? player === lanSide.value
      : match.mode === 'pvp'
        ? true
        : player === BLACK
    tone = humanWon ? 'win' : 'loss'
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
      title = humanWon ? '五子连珠，你赢了' : `${lanOpponentName.value}五子连珠`
      subtitle = lanRole.value === 'spectator'
        ? '局域网观战 · 对局已结束'
        : `局域网对局 · 你执${lanSideLabel.value} · ${lanRoleLabel.value}`
    } else if (match.mode === 'pvp') {
      title = player === BLACK ? '黑方五子连珠' : '白方五子连珠'
      subtitle = '同屏对弈，胜负已分。'
    } else if (humanWon) {
      title = '五子连珠，你赢了'
      subtitle = `在 ${match.moves.length} 手内战胜「${difficultyLabel.value}」棋力。`
    } else {
      title = '这一局，AI 赢了'
      subtitle = '再看一眼棋形，换一种落子顺序试试。'
    }
    if (match.mode === 'ai' || lanActive.value) {
      recordResult('gomoku', humanWon ? 'win' : 'loss')
    }
    sfx(humanWon ? 'win' : 'lose')
  } else {
    if (lanActive.value) {
      subtitle = `局域网对局 · 你执${lanSideLabel.value}`
    }
    if (match.mode === 'ai' || lanActive.value) recordResult('gomoku', 'draw')
    sfx('tick')
  }

  result.value = { show: true, tone, title, subtitle }
}

function pointFromEvent(event) {
  const canvas = canvasRef.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  // CSS zoom / responsive layout can scale the canvas visually.
  // Convert visual client coordinates back to the canvas logical board coordinates.
  const x = ((event.clientX - rect.left) / rect.width) * boardPx
  const y = ((event.clientY - rect.top) / rect.height) * boardPx
  const col = Math.round((x - padding) / cell)
  const row = Math.round((y - padding) / cell)
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return null
  const dx = x - (padding + col * cell)
  const dy = y - (padding + row * cell)
  if (Math.hypot(dx, dy) > cell * 0.62) return null
  return { row, col }
}

function canLocalPlay() {
  if (match.winner || match.draw || match.thinking) return false
  if (lanActive.value) return lanRole.value !== 'spectator' && match.turn === lanSide.value
  if (match.mode === 'ai') return match.turn === BLACK
  return true
}

function handleClick(event) {
  if (!canLocalPlay()) return
  const point = pointFromEvent(event)
  if (!point || match.board[point.row][point.col] !== EMPTY) return
  if (match.turn === BLACK && isForbiddenMove(match.board, point.row, point.col, BLACK)) {
    boardNotice.value = '黑棋禁手：长连、四四或三三不能落子'
    draw()
    return
  }
  if (lanActive.value && lanRole.value === 'guest') {
    lan.send('move', { row: point.row, col: point.col })
    lanNotice.value = '落子已发送，等待房主确认…'
    hover.value = null
    sfx('click')
    draw()
    return
  }
  commitMove(point.row, point.col)
}

function handleMove(event) {
  if (!canLocalPlay()) {
    if (hover.value) {
      hover.value = null
      draw()
    }
    return
  }
  const point = pointFromEvent(event)
  hover.value = point && match.board[point.row][point.col] === EMPTY ? point : null
  draw()
}

function handleLeave() {
  hover.value = null
  draw()
}

function handleClockTimeout(loser) {
  if (!lanActive.value || lanRole.value !== 'host' || resultRecorded.value) return
  const winner = loser === 'black' ? WHITE : BLACK
  lan.send('timeout', { winner, loser })
  finishGame(winner, { network: true, timeout: true })
}

function resignGame() {
  if (!lanActive.value || lanRole.value === 'spectator' || resultRecorded.value) return
  if (!window.confirm('确定认输吗？本局将直接判负。')) return
  const winner = lanSide.value === BLACK ? WHITE : BLACK
  clock.stop()
  if (lanRole.value === 'host') {
    lan.send('resigned', { winner })
    finishGame(winner, { network: true, resign: true })
  } else {
    lanNotice.value = '已认输，等待房主确认…'
    lan.send('resign', {})
  }
}

function requestUndo() {
  if (lanRole.value === 'spectator') return
  if (!lanActive.value || !matchOptions.value.allowUndo || undoPending.value || incomingUndo.value) return
  if (!match.moves.length || match.winner || match.draw) return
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
  if (!match.moves.length) return
  match.moves.pop()
  match.board = createBoard()
  for (const move of match.moves) match.board[move.row][move.col] = move.player
  const last = match.moves[match.moves.length - 1]
  match.turn = last ? (last.player === BLACK ? WHITE : BLACK) : BLACK
  match.winner = null
  match.draw = false
  resultRecorded.value = false
  result.value.show = false
  incomingUndo.value = false
  undoPending.value = false
  lanNotice.value = ''
  clock.handleUndo(match.turn === BLACK ? 'black' : 'white')
  sfx('flip')
  draw()
  sendSnapshot()
}

function undoAction() {
  if (lanActive.value) requestUndo()
  else undo()
}

function undo() {
  if (lanActive.value || match.winner || match.draw || match.thinking || !match.moves.length) return
  stopAI()
  const removed = match.moves.pop()
  if (match.mode === 'ai' && removed?.player === WHITE && match.moves.length) {
    match.moves.pop()
  }
  match.board = createBoard()
  for (const move of match.moves) match.board[move.row][move.col] = move.player
  const last = match.moves[match.moves.length - 1]
  match.turn = last ? (last.player === BLACK ? WHITE : BLACK) : BLACK
  sfx('click')
  draw()
  maybeAI()
}

function setMode(mode) {
  if (lanActive.value || match.mode === mode) return
  match.mode = mode
  startGame()
}

function setDifficulty(level) {
  if (lanActive.value || match.difficulty === level) return
  match.difficulty = level
  startGame()
}

function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  const size = boardPx
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (canvas.width !== Math.round(size * dpr)) {
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    canvas.style.width = `${size}px`
    canvas.style.height = `${size}px`
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, size, size)

  padding = Math.max(30, size * 0.068)
  cell = (size - padding * 2) / (BOARD_SIZE - 1)

  ctx.save()
  roundedRect(ctx, 0, 0, size, size, Math.max(12, size * 0.025))
  ctx.clip()

  const wood = ctx.createLinearGradient(0, 0, size, size)
  wood.addColorStop(0, '#e2c795')
  wood.addColorStop(0.45, '#d5b77f')
  wood.addColorStop(1, '#c3a165')
  ctx.fillStyle = wood
  ctx.fillRect(0, 0, size, size)

  ctx.globalAlpha = 0.18
  ctx.strokeStyle = '#8b683a'
  ctx.lineWidth = 0.7
  for (let i = 0; i < 24; i += 1) {
    const y = (i / 24) * size + Math.sin(i * 1.7) * 9
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(size * 0.3, y + Math.sin(i) * 7, size * 0.7, y - Math.cos(i) * 6, size, y + 3)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  const inner = padding
  ctx.strokeStyle = 'rgba(92, 66, 32, 0.62)'
  ctx.lineWidth = Math.max(0.8, size / 700)
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    const offset = i * cell
    ctx.beginPath()
    ctx.moveTo(inner, inner + offset)
    ctx.lineTo(size - padding, inner + offset)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(inner + offset, inner)
    ctx.lineTo(inner + offset, size - padding)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(80, 56, 26, 0.8)'
  ctx.lineWidth = Math.max(1.1, size / 540)
  ctx.strokeRect(inner, inner, size - padding * 2, size - padding * 2)

  ctx.fillStyle = 'rgba(82, 58, 28, 0.68)'
  for (const row of [3, 7, 11]) {
    for (const col of [3, 7, 11]) {
      ctx.beginPath()
      ctx.arc(inner + col * cell, inner + row * cell, Math.max(2, size / 210), 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.fillStyle = 'rgba(94, 70, 38, 0.46)'
  ctx.font = `${Math.max(8, Math.round(size / 58))}px "Cascadia Code", monospace`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    ctx.fillText(COLUMNS[i], inner + i * cell, padding * 0.46)
    ctx.fillText(COLUMNS[i], inner + i * cell, size - padding * 0.44)
  }
  ctx.textAlign = 'right'
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    ctx.fillText(String(BOARD_SIZE - i), padding * 0.46, inner + i * cell)
  }

  const stoneRadius = cell * 0.43

  function drawStone(row, col, player, alpha = 1) {
    const cx = inner + col * cell
    const cy = inner + row * cell
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.shadowColor = 'rgba(42, 28, 11, 0.4)'
    ctx.shadowBlur = stoneRadius * 0.55
    ctx.shadowOffsetY = stoneRadius * 0.22
    const gradient = ctx.createRadialGradient(
      cx - stoneRadius * 0.32,
      cy - stoneRadius * 0.38,
      stoneRadius * 0.1,
      cx,
      cy,
      stoneRadius,
    )
    if (player === BLACK) {
      gradient.addColorStop(0, '#6b746e')
      gradient.addColorStop(0.3, '#2e3531')
      gradient.addColorStop(1, '#090c0a')
    } else {
      gradient.addColorStop(0, '#ffffff')
      gradient.addColorStop(0.55, '#f0eadc')
      gradient.addColorStop(1, '#c5bca8')
    }
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(cx, cy, stoneRadius, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.strokeStyle = player === BLACK ? 'rgba(255,255,255,0.13)' : 'rgba(99,80,48,0.35)'
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.restore()
  }

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const player = match.board[row][col]
      if (player !== EMPTY) drawStone(row, col, player)
    }
  }

  if (forbidden.value.size) {
    ctx.save()
    ctx.strokeStyle = 'rgba(177, 58, 47, 0.78)'
    ctx.lineWidth = Math.max(1.4, size / 380)
    for (const key of forbidden.value.keys()) {
      const [row, col] = key.split(',').map(Number)
      const cx = inner + col * cell
      const cy = inner + row * cell
      const mark = stoneRadius * 0.42
      ctx.beginPath()
      ctx.moveTo(cx - mark, cy - mark)
      ctx.lineTo(cx + mark, cy + mark)
      ctx.moveTo(cx + mark, cy - mark)
      ctx.lineTo(cx - mark, cy + mark)
      ctx.stroke()
    }
    ctx.restore()
  }

  if (hover.value && !match.winner && !match.draw) {
    drawStone(hover.value.row, hover.value.col, match.turn, 0.34)
  }

  const last = match.moves[match.moves.length - 1]
  if (last) {
    const cx = inner + last.col * cell
    const cy = inner + last.row * cell
    ctx.beginPath()
    ctx.arc(cx, cy, Math.max(2.2, stoneRadius * 0.18), 0, Math.PI * 2)
    ctx.fillStyle = last.player === BLACK ? 'rgba(233, 197, 122, 0.95)' : 'rgba(162, 67, 55, 0.9)'
    ctx.fill()
  }

  if (match.winner) {
    const { line } = match.winner
    const first = line[0]
    const lastPoint = line[line.length - 1]
    ctx.save()
    ctx.strokeStyle = 'rgba(235, 187, 90, 0.9)'
    ctx.lineWidth = Math.max(2, size / 240)
    ctx.shadowColor = 'rgba(235, 187, 90, 0.65)'
    ctx.shadowBlur = 10
    ctx.beginPath()
    ctx.moveTo(inner + first.col * cell, inner + first.row * cell)
    ctx.lineTo(inner + lastPoint.col * cell, inner + lastPoint.row * cell)
    ctx.stroke()
    ctx.restore()
    for (const point of line) {
      ctx.beginPath()
      ctx.arc(inner + point.col * cell, inner + point.row * cell, stoneRadius + 3, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(244, 205, 119, 0.7)'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
  }

  ctx.restore()
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + width, y, x + width, y + height, radius)
  ctx.arcTo(x + width, y + height, x, y + height, radius)
  ctx.arcTo(x, y + height, x, y, radius)
  ctx.arcTo(x, y, x + width, y, radius)
  ctx.closePath()
}

function resize() {
  const stage = stageRef.value
  if (!stage) return
  // Use clientWidth (layout pixels), not getBoundingClientRect().width:
  // under CSS zoom the latter is the visually scaled size and would make
  // the canvas height/width disagree after max-width kicks in.
  const width = stage.clientWidth || stage.getBoundingClientRect().width
  if (width < 10) return
  boardPx = Math.floor(Math.min(width, 600))
  draw()
}

function handleLanMessage({ event, payload }) {
  if (event === 'start') {
    if (payload?.gameId && payload.gameId !== 'gomoku') {
      lanNotice.value = '房主正在玩另一款游戏'
      return
    }
    if (lanRole.value !== 'host') beginGuestGame(payload)
    return
  }
  if (!lanActive.value) return

  if (lanRole.value === 'spectator') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    else if (event === 'resigned') finishGame(Number(payload?.winner) === BLACK ? BLACK : WHITE, { network: true, resign: true })
    else if (event === 'timeout') finishGame(Number(payload?.winner) === BLACK ? BLACK : WHITE, { network: true, timeout: true })
    return
  }

  if (lanRole.value === 'guest') {
    if (event === 'snapshot' && payload?.state) applySnapshot(payload.state)
    else if (event === 'resigned') {
      finishGame(Number(payload?.winner) === BLACK ? BLACK : WHITE, { network: true, resign: true })
    } else if (event === 'timeout') {
      finishGame(Number(payload?.winner) === BLACK ? BLACK : WHITE, { network: true, timeout: true })
    } else if (event === 'undo-request') {
      if (resultRecorded.value || match.winner || match.draw) return
      incomingUndo.value = true
      lanNotice.value = '对方请求悔棋，请选择同意或拒绝'
    } else if (event === 'undo-accepted') {      incomingUndo.value = false
      undoPending.value = false
      lanNotice.value = '悔棋已生效'
    } else if (event === 'undo-rejected') {
      undoPending.value = false
      lanNotice.value = '对方拒绝了悔棋请求'
    }
    return
  }

  if (lanRole.value === 'host') {
    if (event === 'move') {
      const row = Number(payload?.row)
      const col = Number(payload?.col)
      if (!Number.isInteger(row) || !Number.isInteger(col)) return
      if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return
      if (match.turn !== WHITE || match.board[row][col] !== EMPTY) return
      commitMove(row, col, { remote: true })
    } else if (event === 'rematch-request') {
      startGame()
    } else if (event === 'resign') {
      const winner = lanSide.value
      lan.send('resigned', { winner })
      finishGame(winner, { network: true, resign: true })
    } else if (event === 'undo-request') {
      if (!matchOptions.value.allowUndo || resultRecorded.value || match.winner || match.draw) {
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
  if (payload.type !== 'left') return
  if (lanActive.value && lanRole.value === 'host') {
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
  lanSide.value = BLACK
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
  recordPlay('gomoku')
  nextTick(() => {
    resize()
    resizeObserver = new ResizeObserver(resize)
    if (stageRef.value) resizeObserver.observe(stageRef.value)
  })
})

onBeforeUnmount(() => {
  disposed = true
  stopAI()
  offLanMessage?.()
  offLanPeer?.()
  offLanClosed?.()
  if (lan.state.mode) lan.leave()
  resizeObserver?.disconnect()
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
        <div class="board-topline">
          <div class="turn-info">
            <span class="stone-dot" :class="match.turn === BLACK ? 'black' : 'white'"></span>
            <strong>{{ statusText }}</strong>
            <span v-if="lanActive" class="lan-badge">LAN</span>
            <span v-if="match.thinking" class="thinking"><i class="dot"></i><i class="dot"></i><i class="dot"></i></span>
          </div>
          <div class="board-meta">
            <span>第 {{ match.moves.length + 1 }} 手</span>
            <span>{{ lastMoveLabel }}</span>
          </div>
        </div>

        <div v-if="lanActive && clock.enabled" class="online-clock">
          <span :class="{ active: clock.active === 'black' }">黑 {{ clock.blackText }}</span>
          <span class="online-clock-step">本步 {{ clock.moveText }}</span>
          <span :class="{ active: clock.active === 'white' }">白 {{ clock.whiteText }}</span>
        </div>

        <div v-if="incomingUndo" class="online-request">
          <span>{{ lanOpponentName }} 请求悔棋</span>
          <button type="button" class="request-accept" @click="acceptUndo">同意</button>
          <button type="button" class="request-reject" @click="rejectUndo">拒绝</button>
        </div>

        <div ref="stageRef" class="canvas-stage">
          <canvas
            ref="canvasRef"
            class="gomoku-canvas"
            aria-label="五子棋棋盘，十五路"
            @click="handleClick"
            @mousemove="handleMove"
            @mouseleave="handleLeave"
          ></canvas>
        </div>

        <div class="board-hint">
          <span><i class="hint-key"></i> 星位</span>
          <span>黑棋先行 · 黑棋有三三/四四/长连禁手</span>
          <span v-if="lanActive">联机 · {{ lanViewLabel }}</span>
          <span v-else-if="match.mode === 'ai'">你执黑 · AI 执白</span>
        </div>
        <p v-if="boardNotice" class="forbidden-note">{{ boardNotice }}</p>
      </section>

      <aside class="play-side" :class="{ 'mobile-open': mobileSideOpen }">
        <button class="mobile-side-close" type="button" @click="mobileSideOpen = false">关闭</button>
        <div class="side-card">
          <div class="side-card-title"><span>对局设置</span><span>SETTINGS</span></div>

          <div v-if="!lanActive" class="mode-switch">
            <button type="button" :class="{ active: match.mode === 'ai' }" @click="setMode('ai')">人机对战</button>
            <button type="button" :class="{ active: match.mode === 'pvp' }" @click="setMode('pvp')">双人同屏</button>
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
            <div class="player-chip" :class="{ active: match.turn === BLACK && !match.winner }">
              <span class="player-avatar black-avatar">黑</span>
              <span>
                <span class="player-name">{{ lanActive ? (lanSide === BLACK ? '你' : lanOpponentName) : match.mode === 'ai' ? '你' : '玩家一' }}</span>
                <span class="player-sub">BLACK · 先手{{ lanActive ? ' · LAN' : '' }}</span>
              </span>
            </div>
            <div class="player-chip" :class="{ active: match.turn === WHITE && !match.winner }">
              <span class="player-avatar white-avatar">白</span>
              <span>
                <span class="player-name">{{ lanActive ? (lanSide === WHITE ? '你' : lanOpponentName) : match.mode === 'ai' ? 'AI · ' + difficultyLabel : '玩家二' }}</span>
                <span class="player-sub">WHITE · 后手{{ lanActive ? ' · LAN' : '' }}</span>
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
          <div class="side-card-title"><span>棋局</span><span>GAME</span></div>
          <div class="side-row"><span class="label">已落子</span><span class="value">{{ match.moves.length }} 手</span></div>
          <div class="side-row"><span class="label">最近一手</span><span class="value">{{ lastMoveLabel }}</span></div>
          <div class="side-row"><span class="label">棋盘</span><span class="value">15 × 15</span></div>
          <div v-if="lanActive" class="side-row"><span class="label">步时</span><span class="value">{{ matchOptions.moveSeconds ? `${matchOptions.moveSeconds} 秒` : '不限' }}</span></div>
          <div v-if="lanActive" class="side-row"><span class="label">局时</span><span class="value">{{ matchOptions.gameSeconds ? `${matchOptions.gameSeconds / 60} 分钟` : '不限' }}</span></div>
          <div v-if="lanActive" class="side-row"><span class="label">悔棋</span><span class="value">{{ matchOptions.allowUndo ? '需同意' : '不允许' }}</span></div>
          <div class="side-actions">
            <button class="btn btn-sm" type="button" :disabled="undoDisabled" @click="undoAction">
              <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M6 5 3 8l3 3M3.5 8H11a4 4 0 0 1 0 8H9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              悔棋
            </button>
            <button class="btn btn-sm primary-soft" type="button" @click="startGame()">重开</button>
          </div>
        </div>

        <div class="side-card history-card">
          <div class="side-card-title"><span>落子记录</span><span>{{ match.moves.length }} MOVES</span></div>
          <div v-if="!recentMoves.length" class="empty-note">棋盘还很安静。<br />落下第一颗子吧。</div>
          <ol v-else class="move-list">
            <li v-for="(move, index) in recentMoves" :key="match.moves.length - index">
              <span class="move-no">{{ String(match.moves.length - index).padStart(2, '0') }}</span>
              <i class="move-stone" :class="move.player === BLACK ? 'black' : 'white'"></i>
              <span>{{ move.player === BLACK ? '黑' : '白' }}</span>
              <strong>{{ COLUMNS[move.col] }}{{ BOARD_SIZE - move.row }}</strong>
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
        { label: '总手数', value: `${match.moves.length} 手` },
        { label: '对局模式', value: lanActive ? `局域网 · ${lanRoleLabel}` : match.mode === 'ai' ? `人机 · ${difficultyLabel}` : '双人同屏' },
        { label: '棋盘', value: '15 × 15' },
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
.board-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  max-width: 600px;
  margin: 0 auto 13px;
  padding: 0 2px;
}

.online-clock {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  max-width: 600px;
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
  max-width: 600px;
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

.stone-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35);
}

.stone-dot.black {
  background: radial-gradient(circle at 34% 28%, #737c76, #111512 65%, #050706);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.stone-dot.white {
  background: radial-gradient(circle at 34% 28%, #fff, #e9e2d4 60%, #c9c0ad);
}

.thinking {
  display: inline-flex;
  gap: 3px;
  margin-left: 2px;
}

.thinking .dot {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--jade);
  animation: blink 1.1s ease-in-out infinite;
}

.thinking .dot:nth-child(2) {
  animation-delay: 0.15s;
}

.thinking .dot:nth-child(3) {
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
  letter-spacing: 0.06em;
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

.canvas-stage {
  display: flex;
  justify-content: center;
  width: 100%;
}

.gomoku-canvas {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 14px;
  box-shadow:
    0 24px 60px rgba(0, 0, 0, 0.35),
    0 0 0 1px rgba(231, 200, 144, 0.18);
  cursor: crosshair;
  touch-action: manipulation;
}

.board-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 600px;
  margin: 13px auto 0;
  padding: 0 2px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.05em;
}

.board-hint span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.forbidden-note {
  margin-top: 7px;
  color: #d9897d;
  font-size: calc((9px) * var(--text-scale, 1));
  text-align: center;
}

.hint-key {
  display: inline-block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #85663d;
}

.mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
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
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.difficulty {
  margin-top: 14px;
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

.black-avatar {
  background: radial-gradient(circle at 34% 28%, #59635d, #111512 70%);
  color: #b7c2b9;
}

.white-avatar {
  background: radial-gradient(circle at 34% 28%, #fbf8ef, #e4dccb 70%);
  color: #5b564b;
  border-color: rgba(255, 255, 255, 0.2);
}

.side-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
  margin-top: 13px;
}

.primary-soft {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.07);
  color: var(--jade);
}

.primary-soft:hover {
  background: rgba(var(--accent-rgb), 0.13);
  color: #c5f5dd;
}

.history-card {
  min-height: 160px;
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
  gap: 8px;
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

.move-stone {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.move-stone.black {
  background: #1c2320;
  border: 1px solid rgba(255, 255, 255, 0.28);
}

.move-stone.white {
  background: #ddd6c7;
}

.move-list strong {
  margin-left: auto;
  color: var(--text-soft);
  font-family: var(--font-mono);
  font-size: calc((10px) * var(--text-scale, 1));
  font-weight: 400;
}

@media (max-width: 840px) {
  .history-card {
    min-height: 0;
  }

  .move-list {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0 14px;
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

  .board-topline {
    max-width: none;
    margin-bottom: 4px;
  }

  .board-hint {
    display: none;
  }

  .canvas-stage {
    width: min(100%, calc(100dvh - 128px));
    margin: 0 auto;
  }
}
</style>
