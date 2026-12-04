export const REVERSI_SIZE = 8
export const REVERSI_EMPTY = 0
export const REVERSI_BLACK = 1
export const REVERSI_WHITE = 2

export const REVERSI_LEVELS = [
  { id: 'easy', label: '入门', depth: 1 },
  { id: 'normal', label: '进阶', depth: 2 },
  { id: 'hard', label: '大师', depth: 4 },
]

const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
]

export function createBoard() {
  const board = Array.from({ length: REVERSI_SIZE }, () => Array(REVERSI_SIZE).fill(REVERSI_EMPTY))
  board[3][3] = REVERSI_WHITE
  board[4][4] = REVERSI_WHITE
  board[3][4] = REVERSI_BLACK
  board[4][3] = REVERSI_BLACK
  return board
}

export function cloneBoard(board) {
  return board.map((row) => row.slice())
}

export function opponentOf(player) {
  return player === REVERSI_BLACK ? REVERSI_WHITE : REVERSI_BLACK
}

export function playerLabel(player) {
  return player === REVERSI_BLACK ? '黑方' : '白方'
}

function inside(row, col) {
  return row >= 0 && row < REVERSI_SIZE && col >= 0 && col < REVERSI_SIZE
}

export function flipsFor(board, row, col, player) {
  if (!inside(row, col) || board[row][col] !== REVERSI_EMPTY) return []
  const opponent = opponentOf(player)
  const flips = []
  for (const [dr, dc] of DIRECTIONS) {
    const line = []
    let r = row + dr
    let c = col + dc
    while (inside(r, c) && board[r][c] === opponent) {
      line.push({ row: r, col: c })
      r += dr
      c += dc
    }
    if (inside(r, c) && board[r][c] === player && line.length) flips.push(...line)
  }
  return flips
}

export function getLegalMoves(board, player) {
  const moves = []
  for (let row = 0; row < REVERSI_SIZE; row += 1) {
    for (let col = 0; col < REVERSI_SIZE; col += 1) {
      const flips = flipsFor(board, row, col, player)
      if (flips.length) moves.push({ row, col, flips })
    }
  }
  return moves
}

export function placeDisc(board, row, col, player) {
  const flips = flipsFor(board, row, col, player)
  if (!flips.length) return null
  board[row][col] = player
  for (const point of flips) board[point.row][point.col] = player
  return { row, col, player, flips }
}

export function getScore(board) {
  let black = 0
  let white = 0
  for (const row of board) {
    for (const cell of row) {
      if (cell === REVERSI_BLACK) black += 1
      else if (cell === REVERSI_WHITE) white += 1
    }
  }
  return { black, white }
}

export function isBoardFull(board) {
  return board.every((row) => row.every((cell) => cell !== REVERSI_EMPTY))
}

export function isGameOver(board, player) {
  return getLegalMoves(board, player).length === 0 && getLegalMoves(board, opponentOf(player)).length === 0
}

const POSITION_WEIGHTS = [
  [100, -20, 10, 5, 5, 10, -20, 100],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [100, -20, 10, 5, 5, 10, -20, 100],
]

export function evaluateBoard(board, player) {
  const opponent = opponentOf(player)
  let score = 0
  for (let row = 0; row < REVERSI_SIZE; row += 1) {
    for (let col = 0; col < REVERSI_SIZE; col += 1) {
      const cell = board[row][col]
      if (cell === player) score += POSITION_WEIGHTS[row][col]
      else if (cell === opponent) score -= POSITION_WEIGHTS[row][col]
    }
  }
  return score
}

function minimax(board, depth, alpha, beta, maximizing, aiPlayer) {
  const player = maximizing ? aiPlayer : opponentOf(aiPlayer)
  const moves = getLegalMoves(board, player)
  if (depth === 0) return { score: evaluateBoard(board, aiPlayer), move: null }
  if (!moves.length) {
    if (getLegalMoves(board, opponentOf(player)).length) {
      return minimax(board, depth, alpha, beta, !maximizing, aiPlayer)
    }
    return { score: evaluateBoard(board, aiPlayer), move: null }
  }
  let best = moves[0]
  if (maximizing) {
    let bestScore = -Infinity
    for (const move of moves) {
      const next = cloneBoard(board)
      placeDisc(next, move.row, move.col, player)
      const result = minimax(next, depth - 1, alpha, beta, false, aiPlayer)
      if (result.score > bestScore) {
        bestScore = result.score
        best = move
      }
      alpha = Math.max(alpha, bestScore)
      if (beta <= alpha) break
    }
    return { score: bestScore, move: best }
  }
  let bestScore = Infinity
  for (const move of moves) {
    const next = cloneBoard(board)
    placeDisc(next, move.row, move.col, player)
    const result = minimax(next, depth - 1, alpha, beta, true, aiPlayer)
    if (result.score < bestScore) {
      bestScore = result.score
      best = move
    }
    beta = Math.min(beta, bestScore)
    if (beta <= alpha) break
  }
  return { score: bestScore, move: best }
}

export function chooseAIMove(board, player, difficulty = 'normal') {
  const moves = getLegalMoves(board, player)
  if (!moves.length) return null
  if (difficulty === 'easy') return moves[Math.floor(Math.random() * moves.length)]

  if (difficulty === 'normal') {
    const corners = moves.filter((move) => [0, 7].includes(move.row) && [0, 7].includes(move.col))
    if (corners.length) return corners[Math.floor(Math.random() * corners.length)]
    return moves.reduce((best, move) => (move.flips.length > best.flips.length ? move : best), moves[0])
  }

  const level = REVERSI_LEVELS.find((item) => item.id === difficulty) ?? REVERSI_LEVELS[1]
  const result = minimax(board, level.depth, -Infinity, Infinity, true, player)
  return result.move ?? moves[0]
}

export function countMoves(board, player) {
  return getLegalMoves(board, player).length
}
