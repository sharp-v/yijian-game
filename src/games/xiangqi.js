export const RED = 'red'
export const BLACK = 'black'
export const ROWS = 10
export const COLS = 9

export const PIECE_NAMES = {
  red: { K: '帅', A: '仕', E: '相', H: '马', R: '车', C: '炮', P: '兵' },
  black: { K: '将', A: '士', E: '象', H: '马', R: '车', C: '炮', P: '卒' },
}

const BACK_RANK = ['R', 'H', 'E', 'A', 'K', 'A', 'E', 'H', 'R']
const HORSE_STEPS = [
  [-2, -1],
  [-2, 1],
  [2, -1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
]
const ORTHO = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
const DIAGONAL = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
]

const MATE = 1_000_000

export function otherSide(side) {
  return side === RED ? BLACK : RED
}

export function inBounds(row, col) {
  return row >= 0 && row < ROWS && col >= 0 && col < COLS
}

export function inPalace(side, row, col) {
  if (col < 3 || col > 5) return false
  return side === RED ? row >= 7 && row <= 9 : row >= 0 && row <= 2
}

export function onOwnSide(side, row) {
  return side === RED ? row >= 5 : row <= 4
}

export function createInitialBoard() {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null))
  let id = 0
  const put = (row, col, type, side) => {
    board[row][col] = { id: `${side}-${type}-${id++}`, type, side }
  }

  BACK_RANK.forEach((type, col) => {
    put(0, col, type, BLACK)
    put(9, col, type, RED)
  })
  ;[1, 7].forEach((col) => {
    put(2, col, 'C', BLACK)
    put(7, col, 'C', RED)
  })
  ;[0, 2, 4, 6, 8].forEach((col) => {
    put(3, col, 'P', BLACK)
    put(6, col, 'P', RED)
  })

  return board
}

export function cloneBoard(board) {
  return board.map((row) => row.slice())
}

export function findKing(board, side) {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const piece = board[row][col]
      if (piece && piece.side === side && piece.type === 'K') return { row, col }
    }
  }
  return null
}

/**
 * True when `side`'s king is attacked. Handles rook, cannon, horse, pawn,
 * adjacent king and the flying-general rule.
 */
export function isInCheck(board, side) {
  const king = findKing(board, side)
  if (!king) return true
  const enemy = otherSide(side)
  const { row: kr, col: kc } = king

  for (const [dr, dc] of ORTHO) {
    let r = kr + dr
    let c = kc + dc
    let screens = 0
    while (inBounds(r, c)) {
      const piece = board[r][c]
      if (piece) {
        if (screens === 0) {
          if (piece.side === enemy) {
            if (piece.type === 'R') return true
            const distance = Math.abs(r - kr) + Math.abs(c - kc)
            if (piece.type === 'K' && (distance === 1 || dc === 0)) return true
          }
          screens = 1
        } else {
          if (piece.side === enemy && piece.type === 'C') return true
          break
        }
      }
      r += dr
      c += dc
    }
  }

  for (const [dr, dc] of HORSE_STEPS) {
    const hr = kr + dr
    const hc = kc + dc
    if (!inBounds(hr, hc)) continue
    const horse = board[hr][hc]
    if (!horse || horse.side !== enemy || horse.type !== 'H') continue
    let lr = hr
    let lc = hc
    if (Math.abs(dr) === 2) lr = hr - dr / 2
    else lc = hc - dc / 2
    if (inBounds(lr, lc) && !board[lr][lc]) return true
  }

  if (enemy === RED) {
    const above = board[kr + 1]?.[kc]
    if (above && above.side === RED && above.type === 'P') return true
    for (const dc of [-1, 1]) {
      const beside = board[kr]?.[kc + dc]
      if (beside && beside.side === RED && beside.type === 'P' && kr <= 4) return true
    }
  } else {
    const below = board[kr - 1]?.[kc]
    if (below && below.side === BLACK && below.type === 'P') return true
    for (const dc of [-1, 1]) {
      const beside = board[kr]?.[kc + dc]
      if (beside && beside.side === BLACK && beside.type === 'P' && kr >= 5) return true
    }
  }

  return false
}

function canLand(board, row, col, side) {
  if (!inBounds(row, col)) return false
  const target = board[row][col]
  return !target || target.side !== side
}

export function pseudoMovesFrom(board, row, col) {
  const piece = board[row]?.[col]
  if (!piece) return []
  const { side, type } = piece
  const moves = []
  const add = (r, c) => {
    if (canLand(board, r, c, side)) moves.push({ row: r, col: c })
  }

  if (type === 'K') {
    for (const [dr, dc] of ORTHO) {
      const r = row + dr
      const c = col + dc
      if (inPalace(side, r, c)) add(r, c)
    }
  } else if (type === 'A') {
    for (const [dr, dc] of DIAGONAL) {
      const r = row + dr
      const c = col + dc
      if (inPalace(side, r, c)) add(r, c)
    }
  } else if (type === 'E') {
    for (const [dr, dc] of DIAGONAL) {
      const r = row + dr * 2
      const c = col + dc * 2
      if (!inBounds(r, c) || !onOwnSide(side, r)) continue
      if (board[row + dr]?.[col + dc]) continue
      add(r, c)
    }
  } else if (type === 'H') {
    for (const [dr, dc] of HORSE_STEPS) {
      const r = row + dr
      const c = col + dc
      if (!inBounds(r, c)) continue
      const legRow = Math.abs(dr) === 2 ? row + dr / 2 : row
      const legCol = Math.abs(dc) === 2 ? col + dc / 2 : col
      if (board[legRow]?.[legCol]) continue
      add(r, c)
    }
  } else if (type === 'R') {
    for (const [dr, dc] of ORTHO) {
      let r = row + dr
      let c = col + dc
      while (inBounds(r, c)) {
        if (!board[r][c]) moves.push({ row: r, col: c })
        else {
          if (board[r][c].side !== side) moves.push({ row: r, col: c })
          break
        }
        r += dr
        c += dc
      }
    }
  } else if (type === 'C') {
    for (const [dr, dc] of ORTHO) {
      let r = row + dr
      let c = col + dc
      let screen = false
      while (inBounds(r, c)) {
        const target = board[r][c]
        if (!screen) {
          if (!target) moves.push({ row: r, col: c })
          else screen = true
        } else if (target) {
          if (target.side !== side) moves.push({ row: r, col: c })
          break
        }
        r += dr
        c += dc
      }
    }
  } else if (type === 'P') {
    const forward = side === RED ? -1 : 1
    add(row + forward, col)
    const crossed = side === RED ? row <= 4 : row >= 5
    if (crossed) {
      add(row, col - 1)
      add(row, col + 1)
    }
  }

  return moves.filter((move) => board[move.row][move.col]?.type !== 'K')
}

export function legalMovesFrom(board, row, col) {
  const piece = board[row]?.[col]
  if (!piece) return []
  const moves = []
  for (const target of pseudoMovesFrom(board, row, col)) {
    const captured = board[target.row][target.col]
    board[target.row][target.col] = piece
    board[row][col] = null
    if (!isInCheck(board, piece.side)) moves.push(target)
    board[row][col] = piece
    board[target.row][target.col] = captured
  }
  return moves
}

const PIECE_VALUES = { K: 10000, R: 900, C: 450, H: 400, E: 200, A: 200, P: 100 }

/** Static material + mobility evaluation, positive means red is ahead. */
export function evaluatePosition(board) {
  let material = 0
  let mobility = 0
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const piece = board[row][col]
      if (!piece) continue
      const value = PIECE_VALUES[piece.type] || 0
      material += piece.side === RED ? value : -value
      const moves = legalMovesFrom(board, row, col).length
      mobility += piece.side === RED ? moves : -moves
    }
  }
  return Math.round(material + mobility * 3)
}

export function getAllLegalMoves(board, side) {
  const moves = []
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const piece = board[row][col]
      if (!piece || piece.side !== side) continue
      for (const target of legalMovesFrom(board, row, col)) {
        moves.push({
          from: { row, col },
          to: { row: target.row, col: target.col },
          piece,
        })
      }
    }
  }
  return moves
}

export function makeMove(board, from, to) {
  const piece = board[from.row][from.col]
  if (!piece) return null
  const captured = board[to.row][to.col]
  board[from.row][from.col] = null
  board[to.row][to.col] = piece
  return captured
}

export function getStatus(board, side) {
  const inCheck = isInCheck(board, side)
  const moves = getAllLegalMoves(board, side)
  if (!moves.length) return inCheck ? 'checkmate' : 'stalemate'
  return inCheck ? 'check' : 'normal'
}

const BASE_VALUES = {
  K: 100_000,
  R: 900,
  C: 450,
  H: 420,
  E: 200,
  A: 200,
  P: 100,
}

function pieceValue(piece, row, col) {
  let value = BASE_VALUES[piece.type] ?? 0
  if (piece.type === 'P') {
    const crossed = piece.side === RED ? row <= 4 : row >= 5
    if (crossed) value += 80
    const advance = piece.side === RED ? 6 - row : row - 3
    value += Math.max(0, advance) * 3
    if (col >= 3 && col <= 5) value += 8
  } else if (piece.type === 'H') {
    value += (4 - Math.abs(col - 4)) * 6
  } else if (piece.type === 'C') {
    value += (4 - Math.abs(col - 4)) * 3
  } else if (piece.type === 'R' && (col === 0 || col === 8)) {
    value += 12
  }
  return value
}

export function evaluateFor(board, perspective) {
  let score = 0
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const piece = board[row][col]
      if (!piece) continue
      const value = pieceValue(piece, row, col)
      score += piece.side === perspective ? value : -value
    }
  }
  return score
}

function orderMoves(board, moves) {
  return moves
    .map((move) => {
      const target = board[move.to.row][move.to.col]
      let priority = 0
      if (target) {
        priority += (BASE_VALUES[target.type] ?? 0) * 10 - (BASE_VALUES[move.piece.type] ?? 0)
      }
      return { move, priority }
    })
    .sort((a, b) => b.priority - a.priority)
    .map((entry) => entry.move)
}

function search(board, side, depth, alpha, beta, ply) {
  const moves = getAllLegalMoves(board, side)
  if (!moves.length) return -MATE + ply
  if (depth <= 0) return evaluateFor(board, side)

  let best = -Infinity
  for (const move of orderMoves(board, moves)) {
    const captured = makeMove(board, move.from, move.to)
    const value = -search(board, otherSide(side), depth - 1, -beta, -alpha, ply + 1)
    makeMove(board, move.to, move.from)
    if (captured) board[move.to.row][move.to.col] = captured

    if (value > best) best = value
    if (best > alpha) alpha = best
    if (alpha >= beta) break
  }
  return best
}

/**
 * Choose a move for the given side. The board is left untouched.
 * easy / normal / hard roughly map to 1 / 2 / 3 plies.
 */
export function chooseAIMove(board, side, difficulty = 'normal') {
  const depth = difficulty === 'easy' ? 1 : difficulty === 'normal' ? 2 : 3
  const moves = getAllLegalMoves(board, side)
  if (!moves.length) return null

  const ordered = orderMoves(board, moves)
  let best = null
  let bestScore = -Infinity
  let alpha = -Infinity

  for (const move of ordered) {
    const captured = makeMove(board, move.from, move.to)
    const value = -search(board, otherSide(side), depth - 1, -Infinity, -alpha, 1)
    makeMove(board, move.to, move.from)
    if (captured) board[move.to.row][move.to.col] = captured

    const jitter = Math.random() * 6
    if (value + jitter > bestScore) {
      bestScore = value + jitter
      best = move
    }
    if (typeof value === 'number' && value > alpha) alpha = value
  }

  return best
}

const RED_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const BLACK_NUMERALS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

function numeral(side, value) {
  return side === RED ? RED_NUMERALS[value - 1] : BLACK_NUMERALS[value - 1]
}

function fileNumber(side, col) {
  return side === RED ? 9 - col : col + 1
}

/**
 * Very readable approximation of traditional Chinese move notation, e.g.
 * 炮八平五 / 马2进3. Handles same-file 前/后 disambiguation.
 */
export function moveToChinese(board, from, to) {
  const piece = board[from.row]?.[from.col]
  if (!piece) return ''
  const { side, type } = piece

  const sameFile = []
  for (let row = 0; row < ROWS; row += 1) {
    const candidate = board[row][from.col]
    if (candidate && candidate.side === side && candidate.type === type) sameFile.push(row)
  }

  let prefix
  let frontMarker = null
  if (sameFile.length > 1) {
    const order = side === RED ? [...sameFile].sort((a, b) => a - b) : [...sameFile].sort((a, b) => b - a)
    const index = order.indexOf(from.row)
    if (order.length === 2) {
      frontMarker = index === 0 ? '前' : '后'
    } else if (order.length === 3) {
      frontMarker = ['前', '中', '后'][index]
    } else {
      frontMarker = numeral(side, index + 1)
    }
  }
  prefix = numeral(side, fileNumber(side, from.col))
  const name = PIECE_NAMES[side][type]
  const forward = side === RED ? to.row < from.row : to.row > from.row
  let action

  if (from.row === to.row) {
    action = `平${numeral(side, fileNumber(side, to.col))}`
  } else if (type === 'H' || type === 'E' || type === 'A') {
    action = `${forward ? '进' : '退'}${numeral(side, fileNumber(side, to.col))}`
  } else {
    action = `${forward ? '进' : '退'}${numeral(side, Math.abs(to.row - from.row))}`
  }

  return frontMarker ? `${frontMarker}${name}${action}` : `${name}${prefix}${action}`
}

export const AI_LEVELS = [
  { id: 'easy', label: '入门', desc: '想一步，适合熟悉走子' },
  { id: 'normal', label: '进阶', desc: '算两步，会吃子也会防守' },
  { id: 'hard', label: '高手', desc: '算三步，喜欢抢先手' },
]
