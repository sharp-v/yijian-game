export const CONNECT4_COLS = 7
export const CONNECT4_ROWS = 6
export const CONNECT4_EMPTY = 0
export const CONNECT4_ONE = 1
export const CONNECT4_TWO = 2

export const CONNECT4_LEVELS = [
  { id: 'easy', label: '入门', depth: 1 },
  { id: 'normal', label: '进阶', depth: 3 },
  { id: 'hard', label: '大师', depth: 5 },
]

export function createBoard() {
  return Array.from({ length: CONNECT4_ROWS }, () => Array(CONNECT4_COLS).fill(CONNECT4_EMPTY))
}

export function cloneBoard(board) {
  return board.map((row) => row.slice())
}

export function validMoves(board) {
  const moves = []
  for (let col = 0; col < CONNECT4_COLS; col += 1) {
    if (board[0][col] === CONNECT4_EMPTY) moves.push(col)
  }
  return moves
}

export function dropDisc(board, col, player) {
  if (col < 0 || col >= CONNECT4_COLS) return null
  for (let row = CONNECT4_ROWS - 1; row >= 0; row -= 1) {
    if (board[row][col] === CONNECT4_EMPTY) {
      board[row][col] = player
      return { row, col, player }
    }
  }
  return null
}

export function checkWin(board, row, col, player) {
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]
  for (const [dr, dc] of directions) {
    const line = [{ row, col }]
    for (const sign of [-1, 1]) {
      let r = row + dr * sign
      let c = col + dc * sign
      while (
        r >= 0 && r < CONNECT4_ROWS
        && c >= 0 && c < CONNECT4_COLS
        && board[r][c] === player
      ) {
        line.push({ row: r, col: c })
        r += dr * sign
        c += dc * sign
      }
    }
    if (line.length >= 4) return line
  }
  return null
}

export function isBoardFull(board) {
  return board[0].every((cell) => cell !== CONNECT4_EMPTY)
}

export function boardFromMoves(moves) {
  const board = createBoard()
  for (const move of moves) dropDisc(board, move.col, move.player)
  return board
}

function evaluateWindow(window, player) {
  const opponent = player === CONNECT4_ONE ? CONNECT4_TWO : CONNECT4_ONE
  const own = window.filter((cell) => cell === player).length
  const other = window.filter((cell) => cell === opponent).length
  const empty = window.filter((cell) => cell === CONNECT4_EMPTY).length
  if (own === 4) return 100000
  if (own === 3 && empty === 1) return 120
  if (own === 2 && empty === 2) return 12
  if (other === 3 && empty === 1) return -150
  if (other === 2 && empty === 2) return -15
  return 0
}

export function evaluateBoard(board, player) {
  let score = 0
  const center = Math.floor(CONNECT4_COLS / 2)
  for (let row = 0; row < CONNECT4_ROWS; row += 1) {
    if (board[row][center] === player) score += 6
  }
  for (let row = 0; row < CONNECT4_ROWS; row += 1) {
    for (let col = 0; col < CONNECT4_COLS; col += 1) {
      if (col + 3 < CONNECT4_COLS) {
        score += evaluateWindow([0, 1, 2, 3].map((offset) => board[row][col + offset]), player)
      }
      if (row + 3 < CONNECT4_ROWS) {
        score += evaluateWindow([0, 1, 2, 3].map((offset) => board[row + offset][col]), player)
      }
      if (row + 3 < CONNECT4_ROWS && col + 3 < CONNECT4_COLS) {
        score += evaluateWindow([0, 1, 2, 3].map((offset) => board[row + offset][col + offset]), player)
      }
      if (row + 3 < CONNECT4_ROWS && col - 3 >= 0) {
        score += evaluateWindow([0, 1, 2, 3].map((offset) => board[row + offset][col - offset]), player)
      }
    }
  }
  return score
}

function winningMove(board, player) {
  for (const col of validMoves(board)) {
    const test = cloneBoard(board)
    const move = dropDisc(test, col, player)
    if (move && checkWin(test, move.row, move.col, player)) return col
  }
  return null
}

function minimax(board, depth, alpha, beta, maximizing, aiPlayer) {
  const human = aiPlayer === CONNECT4_ONE ? CONNECT4_TWO : CONNECT4_ONE
  const moves = validMoves(board)
  if (!moves.length) return { score: 0, col: null }
  if (depth === 0) return { score: evaluateBoard(board, aiPlayer), col: null }

  if (maximizing) {
    let bestScore = -Infinity
    let bestCol = moves[0]
    for (const col of moves) {
      const test = cloneBoard(board)
      const move = dropDisc(test, col, aiPlayer)
      if (move && checkWin(test, move.row, move.col, aiPlayer)) return { score: 100000 + depth, col }
      const result = minimax(test, depth - 1, alpha, beta, false, aiPlayer)
      if (result.score > bestScore) {
        bestScore = result.score
        bestCol = col
      }
      alpha = Math.max(alpha, bestScore)
      if (beta <= alpha) break
    }
    return { score: bestScore, col: bestCol }
  }

  let bestScore = Infinity
  let bestCol = moves[0]
  for (const col of moves) {
    const test = cloneBoard(board)
    const move = dropDisc(test, col, human)
    if (move && checkWin(test, move.row, move.col, human)) return { score: -100000 - depth, col }
    const result = minimax(test, depth - 1, alpha, beta, true, aiPlayer)
    if (result.score < bestScore) {
      bestScore = result.score
      bestCol = col
    }
    beta = Math.min(beta, bestScore)
    if (beta <= alpha) break
  }
  return { score: bestScore, col: bestCol }
}

export function chooseAIMove(board, player, difficulty = 'normal') {
  const moves = validMoves(board)
  if (!moves.length) return null
  if (difficulty === 'easy') {
    const win = winningMove(board, player)
    if (win !== null) return win
    return moves[Math.floor(Math.random() * moves.length)]
  }

  const win = winningMove(board, player)
  if (win !== null) return win
  const opponent = player === CONNECT4_ONE ? CONNECT4_TWO : CONNECT4_ONE
  const block = winningMove(board, opponent)
  if (block !== null) return block

  const level = CONNECT4_LEVELS.find((item) => item.id === difficulty) ?? CONNECT4_LEVELS[1]
  if (difficulty === 'normal') {
    const center = Math.floor(CONNECT4_COLS / 2)
    if (moves.includes(center)) {
      const test = cloneBoard(board)
      dropDisc(test, center, player)
      if (evaluateBoard(test, player) >= 0) return center
    }
    return moves[Math.floor(Math.random() * moves.length)]
  }

  const result = minimax(board, level.depth, -Infinity, Infinity, true, player)
  return result.col ?? moves[Math.floor(Math.random() * moves.length)]
}

export function playerLabel(player) {
  return player === CONNECT4_ONE ? '黑方' : '白方'
}
