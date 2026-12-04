export const BOARD_SIZE = 8
export const EMPTY = 0
export const RED = 'red'
export const BLACK = 'black'

export const CHECKERS_AI_LEVELS = [
  { id: 'easy', label: '入门', desc: '随机选择合法走法' },
  { id: 'normal', label: '进阶', desc: '优先吃子与升王' },
  { id: 'hard', label: '高手', desc: '两步搜索，尽量控制中心' },
]

export function createBoard() {
  const board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY))
  const place = (row, col, side) => {
    board[row][col] = { side, king: false, id: `${side}-${row}-${col}` }
  }
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if ((row + col) % 2 === 1) place(row, col, BLACK)
    }
  }
  for (let row = 5; row < 8; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if ((row + col) % 2 === 1) place(row, col, RED)
    }
  }
  return board
}

function inBounds(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE
}

function directions(piece) {
  if (piece.king) return [[-1, -1], [-1, 1], [1, -1], [1, 1]]
  return piece.side === RED ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
}

function capturesFor(board, row, col) {
  const piece = board[row][col]
  if (!piece) return []
  const moves = []
  for (const [dr, dc] of directions(piece)) {
    const midRow = row + dr
    const midCol = col + dc
    const toRow = row + dr * 2
    const toCol = col + dc * 2
    if (!inBounds(toRow, toCol)) continue
    const middle = board[midRow][midCol]
    if (middle && middle.side !== piece.side && board[toRow][toCol] === EMPTY) {
      moves.push({ from: { row, col }, to: { row: toRow, col: toCol }, capture: { row: midRow, col: midCol } })
    }
  }
  return moves
}

function stepsFor(board, row, col) {
  const piece = board[row][col]
  if (!piece) return []
  const moves = []
  for (const [dr, dc] of directions(piece)) {
    const toRow = row + dr
    const toCol = col + dc
    if (inBounds(toRow, toCol) && board[toRow][toCol] === EMPTY) {
      moves.push({ from: { row, col }, to: { row: toRow, col: toCol }, capture: null })
    }
  }
  return moves
}

export function legalMoves(board, side) {
  const captures = []
  const steps = []
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col]
      if (!piece || piece.side !== side) continue
      captures.push(...capturesFor(board, row, col))
      steps.push(...stepsFor(board, row, col))
    }
  }
  return captures.length ? captures : steps
}

export function movesForCell(board, row, col, side) {
  return legalMoves(board, side).filter(
    (move) => move.from.row === row && move.from.col === col,
  )
}

export function applyMove(board, move) {
  const piece = board[move.from.row][move.from.col]
  if (!piece) return board
  const next = board.map((row) => row.slice())
  next[move.from.row][move.from.col] = EMPTY
  if (move.capture) {
    next[move.capture.row][move.capture.col] = EMPTY
  }
  const promoted = !piece.king && (
    (piece.side === RED && move.to.row === 0) || (piece.side === BLACK && move.to.row === BOARD_SIZE - 1)
  )
  next[move.to.row][move.to.col] = { ...piece, king: piece.king || promoted }
  return next
}

/** Find the longest capture chain from a starting square (for multi-jump UI). */
export function captureChain(board, from) {
  const piece = board[from.row]?.[from.col]
  if (!piece) return []
  const captures = capturesFor(board, from.row, from.col)
  let best = []
  for (const move of captures) {
    const next = applyMove(board, move)
    const rest = captureChain(next, move.to)
    const sequence = [move, ...rest]
    if (sequence.length > best.length) best = sequence
  }
  return best
}

export function countMaterial(board, side) {
  let score = 0
  for (const row of board) {
    for (const piece of row) {
      if (!piece) continue
      const value = piece.side === side ? 1 : -1
      score += value * (piece.king ? 1.7 : 1)
    }
  }
  return score
}

export function sideHasMoves(board, side) {
  return legalMoves(board, side).length > 0
}

export function chooseAIMove(board, side, difficulty = 'normal') {
  const moves = legalMoves(board, side)
  if (!moves.length) return null
  const scored = moves.map((move) => {
    const next = applyMove(board, move)
    let score = (move.capture ? 8 : 0) + countMaterial(next, side) * 1.2
    if (difficulty === 'hard') {
      const reply = legalMoves(next, side === RED ? BLACK : RED).length
      score += reply * 0.02
    }
    return { move, score, next }
  })

  if (difficulty === 'easy') {
    return scored[Math.floor(Math.random() * scored.length)].move
  }

  scored.sort((a, b) => b.score - a.score)
  if (difficulty === 'normal') return scored[0].move

  let best = scored[0]
  let bestScore = -Infinity
  const opponent = side === RED ? BLACK : RED
  for (const candidate of scored.slice(0, 8)) {
    let worst = Infinity
    const replies = legalMoves(candidate.next, opponent)
    for (const reply of replies) {
      const after = applyMove(candidate.next, reply)
      worst = Math.min(worst, countMaterial(after, side))
    }
    const value = (Number.isFinite(worst) ? worst : -20) + (candidate.move.capture ? 2 : 0)
    if (value > bestScore) {
      bestScore = value
      best = candidate
    }
  }
  return best.move
}
