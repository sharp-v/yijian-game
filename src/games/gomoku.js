export const BOARD_SIZE = 15
export const EMPTY = 0
export const BLACK = 1
export const WHITE = 2

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]

const WIN_SCORE = 10_000_000

export function createBoard(size = BOARD_SIZE) {
  return Array.from({ length: size }, () => Array(size).fill(EMPTY))
}

export function cloneBoard(board) {
  return board.map((row) => row.slice())
}

export function inBounds(board, row, col) {
  return row >= 0 && row < board.length && col >= 0 && col < board.length
}

export function isBoardFull(board) {
  return board.every((row) => row.every((cell) => cell !== EMPTY))
}

export function placeStone(board, row, col, player) {
  if (!inBounds(board, row, col) || board[row][col] !== EMPTY) return false
  board[row][col] = player
  return true
}

/**
 * Return the winning line if `player` has five (or more) in a row through
 * the given point. The returned line is the full contiguous run.
 */
export function checkWin(board, row, col, player) {
  if (!inBounds(board, row, col) || board[row][col] !== player) return null

  for (const [dr, dc] of DIRECTIONS) {
    const line = [{ row, col }]
    for (const sign of [-1, 1]) {
      let r = row + dr * sign
      let c = col + dc * sign
      while (inBounds(board, r, c) && board[r][c] === player) {
        if (sign === -1) line.unshift({ row: r, col: c })
        else line.push({ row: r, col: c })
        r += dr * sign
        c += dc * sign
      }
    }
    if (line.length >= 5) return line
  }
  return null
}

export function checkWinner(board) {
  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board.length; col += 1) {
      const player = board[row][col]
      if (player === EMPTY) continue
      if (checkWin(board, row, col, player)) return player
    }
  }
  return null
}

/** Empty points within `radius` of an existing stone, sorted by centrality. */
export function getCandidateMoves(board, radius = 2) {
  const size = board.length
  const center = (size - 1) / 2
  const seen = new Set()
  const moves = []

  const add = (row, col) => {
    if (!inBounds(board, row, col) || board[row][col] !== EMPTY) return
    const key = row * size + col
    if (seen.has(key)) return
    seen.add(key)
    moves.push({
      row,
      col,
      centrality: Math.abs(row - center) + Math.abs(col - center),
    })
  }

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (board[row][col] === EMPTY) continue
      for (let dr = -radius; dr <= radius; dr += 1) {
        for (let dc = -radius; dc <= radius; dc += 1) {
          if (dr === 0 && dc === 0) continue
          add(row + dr, col + dc)
        }
      }
    }
  }

  if (!moves.length) {
    const mid = Math.floor(center)
    add(mid, mid)
  }

  return moves.sort((a, b) => a.centrality - b.centrality)
}

function lineAt(board, row, col, dr, dc, player) {
  let line = ''
  for (let step = -4; step <= 4; step += 1) {
    if (step === 0) {
      line += 'x'
      continue
    }
    const r = row + dr * step
    const c = col + dc * step
    if (!inBounds(board, r, c)) line += '#'
    else if (board[r][c] === player) line += 'x'
    else if (board[r][c] === EMPTY) line += '.'
    else line += 'o'
  }
  return line
}

const PATTERN_SCORES = [
  ['xxxxx', WIN_SCORE],
  ['.xxxx.', 1_200_000],
  ['.xxxx', 160_000],
  ['xxxx.', 160_000],
  ['.xxx.x.', 120_000],
  ['.x.xxx.', 120_000],
  ['x.xxx', 110_000],
  ['xxx.x', 110_000],
  ['.xxx.', 42_000],
  ['.xx.x.', 24_000],
  ['.x.xx.', 24_000],
  ['xx.x', 8_000],
  ['x.xx', 8_000],
  ['.xx.', 3_600],
  ['.x.x.', 1_600],
  ['x.x', 900],
  ['.x.', 380],
]

function scoreLine(line) {
  let best = 0
  for (const [pattern, score] of PATTERN_SCORES) {
    if (line.includes(pattern)) best = Math.max(best, score)
  }
  return best
}

/** Heuristic value of placing `player` at an empty point. */
export function pointScore(board, row, col, player) {
  const size = board.length
  const center = (size - 1) / 2
  let score = 0
  for (const [dr, dc] of DIRECTIONS) {
    score += scoreLine(lineAt(board, row, col, dr, dc, player))
  }
  const centerBonus = Math.max(0, 14 - Math.abs(row - center) - Math.abs(col - center)) * 6
  return score + centerBonus
}

export function rateMoves(board, player) {
  const opponent = player === BLACK ? WHITE : BLACK
  return getCandidateMoves(board)
    .filter((move) => !isForbiddenMove(board, move.row, move.col, player))
    .map((move) => {
      const attack = pointScore(board, move.row, move.col, player)
      const defense = pointScore(board, move.row, move.col, opponent)
      const score = attack + defense * 0.94 + Math.random() * 12
      return { ...move, attack, defense, score }
    })
}

export function findImmediateWin(board, player) {
  for (const move of getCandidateMoves(board)) {
    if (isForbiddenMove(board, move.row, move.col, player)) continue
    board[move.row][move.col] = player
    const win = checkWin(board, move.row, move.col, player)
    board[move.row][move.col] = EMPTY
    if (win) return move
  }
  return null
}

/**
 * Standard Renju forbidden points for black: overline, double-four and
 * double-three. White has no forbidden points. Five in a row is a win and is
 * therefore checked before the overline rule.
 */
export function isForbiddenMove(board, row, col, player = BLACK) {
  if (player !== BLACK) return false
  if (!inBounds(board, row, col) || board[row][col] !== EMPTY) return false

  board[row][col] = player
  try {
    const winning = checkWin(board, row, col, player)
    if (winning) {
      return winning.length > 5 ? 'overline' : false
    }

    let fours = 0
    let openThrees = 0
    for (const [dr, dc] of DIRECTIONS) {
      const line = lineAt(board, row, col, dr, dc, player)
      if (line.includes('xxxxx')) return 'overline'
      if (hasFour(line)) fours += 1
      if (hasOpenThree(line)) openThrees += 1
    }
    if (fours >= 2) return 'double-four'
    if (openThrees >= 2) return 'double-three'
    return false
  } finally {
    board[row][col] = EMPTY
  }
}

function hasFour(line) {
  return ['.xxxx.', '.xxxx', 'xxxx.', 'xxx.x', 'x.xxx', '.x.xxx', 'xxx.x.'].some((pattern) =>
    line.includes(pattern),
  )
}

function hasOpenThree(line) {
  return ['.xxx.', '.xx.x.', '.x.xx.'].some((pattern) => line.includes(pattern))
}

export function forbiddenPoints(board, player = BLACK) {
  const result = new Map()
  if (player !== BLACK) return result
  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board[row].length; col += 1) {
      if (board[row][col] !== EMPTY) continue
      const reason = isForbiddenMove(board, row, col, player)
      if (reason) result.set(`${row},${col}`, reason)
    }
  }
  return result
}

function legalCandidates(board, player) {
  return getCandidateMoves(board).filter(
    (move) => !isForbiddenMove(board, move.row, move.col, player),
  )
}

function threatCount(board, row, col, player) {
  board[row][col] = player
  let threats = 0
  for (const [dr, dc] of DIRECTIONS) {
    const line = lineAt(board, row, col, dr, dc, player)
    if (hasFour(line) || hasOpenThree(line)) threats += 1
  }
  board[row][col] = EMPTY
  return threats
}

function findDoubleThreat(board, player) {
  const moves = legalCandidates(board, player)
    .map((move) => ({ ...move, threats: threatCount(board, move.row, move.col, player) }))
    .filter((move) => move.threats >= 2)
    .sort((a, b) => b.threats - a.threats)
  return moves[0] || null
}

function evaluateBoard(board, aiPlayer) {
  const opponent = aiPlayer === BLACK ? WHITE : BLACK
  const aiMoves = rateMoves(board, aiPlayer).sort((a, b) => b.score - a.score)
  const opponentMoves = rateMoves(board, opponent).sort((a, b) => b.score - a.score)
  const attack = aiMoves[0] ? aiMoves[0].attack + aiMoves[0].defense * 0.8 : 0
  const defense = opponentMoves[0] ? opponentMoves[0].attack + opponentMoves[0].defense * 0.8 : 0
  return attack - defense * 0.92
}

function negamax(board, player, depth, alpha, beta, aiPlayer, lastMove) {
  if (lastMove) {
    const win = checkWin(board, lastMove.row, lastMove.col, lastMove.player)
    if (win) return lastMove.player === aiPlayer ? WIN_SCORE - depth : -WIN_SCORE + depth
  }
  if (depth <= 0) return evaluateBoard(board, aiPlayer)

  const opponent = player === BLACK ? WHITE : BLACK
  const moves = legalCandidates(board, player)
    .map((move) => {
      const attack = pointScore(board, move.row, move.col, player)
      const defense = pointScore(board, move.row, move.col, opponent)
      return { ...move, score: attack + defense * 0.86 }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 7)

  if (!moves.length) return 0
  let best = -Infinity
  for (const move of moves) {
    board[move.row][move.col] = player
    const value = -negamax(board, opponent, depth - 1, -beta, -alpha, aiPlayer, {
      row: move.row,
      col: move.col,
      player,
    })
    board[move.row][move.col] = EMPTY
    best = Math.max(best, value)
    alpha = Math.max(alpha, value)
    if (alpha >= beta) break
  }
  return best
}

function chooseMasterMove(board, aiPlayer) {
  const opponent = aiPlayer === BLACK ? WHITE : BLACK
  const doubleThreat = findDoubleThreat(board, aiPlayer)
  if (doubleThreat) return doubleThreat
  const blockThreat = findDoubleThreat(board, opponent)
  if (blockThreat) return blockThreat

  const candidates = legalCandidates(board, aiPlayer)
    .map((move) => {
      const attack = pointScore(board, move.row, move.col, aiPlayer)
      const defense = pointScore(board, move.row, move.col, opponent)
      return { ...move, score: attack + defense * 0.9 }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)

  let best = null
  let bestValue = -Infinity
  for (const move of candidates) {
    board[move.row][move.col] = aiPlayer
    const value = -negamax(board, opponent, 3, -Infinity, Infinity, aiPlayer, {
      row: move.row,
      col: move.col,
      player: aiPlayer,
    })
    board[move.row][move.col] = EMPTY
    if (value > bestValue) {
      bestValue = value
      best = move
    }
  }
  return best
}

function evaluateTwoPly(board, aiPlayer) {
  const opponent = aiPlayer === BLACK ? WHITE : BLACK
  const aiMoves = rateMoves(board, aiPlayer)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
  let best = null
  let bestValue = -Infinity

  for (const move of aiMoves) {
    board[move.row][move.col] = aiPlayer
    if (checkWin(board, move.row, move.col, aiPlayer)) {
      board[move.row][move.col] = EMPTY
      return move
    }

    const opponentMoves = rateMoves(board, opponent)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
    let opponentBest = 0
    for (const reply of opponentMoves) {
      board[reply.row][reply.col] = opponent
      const value = checkWin(board, reply.row, reply.col, opponent)
        ? WIN_SCORE * 0.98
        : reply.attack + reply.defense * 0.6
      board[reply.row][reply.col] = EMPTY
      if (value > opponentBest) opponentBest = value
      if (opponentBest >= WIN_SCORE * 0.9) break
    }

    const value = move.attack + move.defense * 0.45 - opponentBest * 0.9
    if (value > bestValue) {
      bestValue = value
      best = move
    }
    board[move.row][move.col] = EMPTY
  }

  return best
}

/**
 * Pick a move. Difficulty controls how much randomness / lookahead is used.
 * The board is never mutated by this function.
 */
export function chooseAIMove(board, aiPlayer, difficulty = 'normal') {
  const opponent = aiPlayer === BLACK ? WHITE : BLACK

  if (isBoardFull(board)) return null

  const stones = board.flat().filter((cell) => cell !== EMPTY).length
  if (stones === 0) {
    const center = Math.floor(board.length / 2)
    return { row: center, col: center }
  }

  const win = findImmediateWin(board, aiPlayer)
  if (win) return win
  const block = findImmediateWin(board, opponent)
  if (block) return block

  if (difficulty === 'hard' && stones >= 3) {
    const move = evaluateTwoPly(board, aiPlayer)
    if (move) return { row: move.row, col: move.col }
  }

  if (difficulty === 'master' && stones >= 2) {
    const move = chooseMasterMove(board, aiPlayer)
    if (move) return { row: move.row, col: move.col }
  }

  const rated = rateMoves(board, aiPlayer).sort((a, b) => b.score - a.score)
  if (!rated.length) return null

  if (difficulty === 'easy') {
    const pool = rated.slice(0, Math.min(6, rated.length))
    const chosen = pool[Math.floor(Math.random() * pool.length)]
    return { row: chosen.row, col: chosen.col }
  }

  if (difficulty === 'normal') {
    if (Math.random() < 0.06 && rated[1]) {
      return { row: rated[1].row, col: rated[1].col }
    }
    return { row: rated[0].row, col: rated[0].col }
  }

  return { row: rated[0].row, col: rated[0].col }
}

export const AI_LEVELS = [
  { id: 'easy', label: '入门', desc: '随性落子，适合熟悉棋盘' },
  { id: 'normal', label: '进阶', desc: '会攻会守，偶尔露出破绽' },
  { id: 'hard', label: '大师', desc: '预判两步，擅长做活与封堵' },
  { id: 'master', label: '宗师', desc: '三步搜索，识别双四与双三威胁' },
]
