const FILES = 'abcdefgh'
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export const CHESS_PIECES = {
  P: { name: '兵', en: 'Pawn', symbol: '♙' },
  N: { name: '马', en: 'Knight', symbol: '♘' },
  B: { name: '象', en: 'Bishop', symbol: '♗' },
  R: { name: '车', en: 'Rook', symbol: '♖' },
  Q: { name: '后', en: 'Queen', symbol: '♕' },
  K: { name: '王', en: 'King', symbol: '♔' },
}

const INITIAL = [
  ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
  ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
  ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
]

export function createChessGame() {
  return {
    board: INITIAL.map((row) => row.slice()),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfmove: 0,
    fullmove: 1,
    history: [],
  }
}

export function cloneState(state) {
  return {
    ...state,
    board: state.board.map((row) => row.slice()),
    castling: { ...state.castling },
    enPassant: state.enPassant ? { ...state.enPassant } : null,
    history: state.history.map((item) => ({ ...item })),
  }
}

export function inside(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8
}

export function colorOf(piece) {
  if (!piece) return null
  return piece === piece.toUpperCase() ? 'w' : 'b'
}

export function isEnemy(piece, color) {
  return Boolean(piece) && colorOf(piece) !== color
}

export function squareName(row, col) {
  return FILES[col] + (8 - row)
}

export function pieceName(piece) {
  if (!piece) return ''
  return CHESS_PIECES[piece.toUpperCase()]?.name ?? ''
}

function addMove(list, row, col, extra = {}) {
  list.push({ row, col, capture: extra.capture ?? false, ...extra })
}

function pawnMoves(state, row, col, color) {
  const moves = []
  const direction = color === 'w' ? -1 : 1
  const oneRow = row + direction
  if (inside(oneRow, col) && !state.board[oneRow][col]) {
    const promotion = oneRow === 0 || oneRow === 7
    addMove(moves, oneRow, col, promotion ? { promotion: 'Q' } : {})
    const startRow = color === 'w' ? 6 : 1
    const twoRow = row + direction * 2
    if (row === startRow && inside(twoRow, col) && !state.board[twoRow][col]) addMove(moves, twoRow, col)
  }
  for (const dc of [-1, 1]) {
    const targetRow = row + direction
    const targetCol = col + dc
    if (!inside(targetRow, targetCol)) continue
    const target = state.board[targetRow][targetCol]
    if (isEnemy(target, color)) {
      addMove(moves, targetRow, targetCol, {
        capture: true,
        promotion: targetRow === 0 || targetRow === 7 ? 'Q' : undefined,
      })
    }
    if (state.enPassant && state.enPassant.row === targetRow && state.enPassant.col === targetCol) {
      addMove(moves, targetRow, targetCol, { capture: true, enPassant: true })
    }
  }
  return moves
}

function knightMoves(state, row, col, color) {
  const moves = []
  for (const [dr, dc] of [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ]) {
    const targetRow = row + dr
    const targetCol = col + dc
    if (!inside(targetRow, targetCol)) continue
    const target = state.board[targetRow][targetCol]
    if (!target || isEnemy(target, color)) addMove(moves, targetRow, targetCol, { capture: Boolean(target) })
  }
  return moves
}

function slideMoves(state, row, col, color, directions) {
  const moves = []
  for (const [dr, dc] of directions) {
    let targetRow = row + dr
    let targetCol = col + dc
    while (inside(targetRow, targetCol)) {
      const target = state.board[targetRow][targetCol]
      if (!target) addMove(moves, targetRow, targetCol)
      else {
        if (isEnemy(target, color)) addMove(moves, targetRow, targetCol, { capture: true })
        break
      }
      targetRow += dr
      targetCol += dc
    }
  }
  return moves
}

function kingMoves(state, row, col, color) {
  const moves = []
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (!dr && !dc) continue
      const targetRow = row + dr
      const targetCol = col + dc
      if (!inside(targetRow, targetCol)) continue
      const target = state.board[targetRow][targetCol]
      if (!target || isEnemy(target, color)) addMove(moves, targetRow, targetCol, { capture: Boolean(target) })
    }
  }
  const homeRow = color === 'w' ? 7 : 0
  if (row === homeRow && col === 4 && !isSquareAttacked(state.board, row, col, color === 'w' ? 'b' : 'w')) {
    const kingSide = color === 'w' ? state.castling.wK : state.castling.bK
    const queenSide = color === 'w' ? state.castling.wQ : state.castling.bQ
    if (kingSide && !state.board[homeRow][5] && !state.board[homeRow][6]) {
      if (
        !isSquareAttacked(state.board, homeRow, 5, color === 'w' ? 'b' : 'w') &&
        !isSquareAttacked(state.board, homeRow, 6, color === 'w' ? 'b' : 'w')
      ) {
        addMove(moves, homeRow, 6, { castle: 'K' })
      }
    }
    if (
      queenSide &&
      !state.board[homeRow][1] &&
      !state.board[homeRow][2] &&
      !state.board[homeRow][3]
    ) {
      if (
        !isSquareAttacked(state.board, homeRow, 3, color === 'w' ? 'b' : 'w') &&
        !isSquareAttacked(state.board, homeRow, 2, color === 'w' ? 'b' : 'w')
      ) {
        addMove(moves, homeRow, 2, { castle: 'Q' })
      }
    }
  }
  return moves
}

export function pseudoMoves(state, row, col) {
  const piece = state.board[row]?.[col]
  if (!piece) return []
  const color = colorOf(piece)
  switch (piece.toLowerCase()) {
    case 'p':
      return pawnMoves(state, row, col, color)
    case 'n':
      return knightMoves(state, row, col, color)
    case 'b':
      return slideMoves(state, row, col, color, [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ])
    case 'r':
      return slideMoves(state, row, col, color, [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ])
    case 'q':
      return slideMoves(state, row, col, color, [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ])
    case 'k':
      return kingMoves(state, row, col, color)
    default:
      return []
  }
}

export function isSquareAttacked(board, row, col, byColor) {
  const pawnDirection = byColor === 'w' ? -1 : 1
  for (const dc of [-1, 1]) {
    const sourceRow = row - pawnDirection
    const sourceCol = col + dc
    if (inside(sourceRow, sourceCol)) {
      const piece = board[sourceRow][sourceCol]
      if (piece && colorOf(piece) === byColor && piece.toLowerCase() === 'p') return true
    }
  }
  for (const [dr, dc] of [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ]) {
    const sourceRow = row + dr
    const sourceCol = col + dc
    if (!inside(sourceRow, sourceCol)) continue
    const piece = board[sourceRow][sourceCol]
    if (piece && colorOf(piece) === byColor && piece.toLowerCase() === 'n') return true
  }
  for (const [dr, dc] of [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ]) {
    const sourceRow = row + dr
    const sourceCol = col + dc
    if (!inside(sourceRow, sourceCol)) continue
    const piece = board[sourceRow][sourceCol]
    if (piece && colorOf(piece) === byColor && piece.toLowerCase() === 'k') return true
  }
  const sliders = [
    {
      directions: [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ],
      slider: 'r',
    },
    {
      directions: [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ],
      slider: 'b',
    },
  ]
  for (const { directions, slider } of sliders) {
    for (const [dr, dc] of directions) {
      let sourceRow = row + dr
      let sourceCol = col + dc
      while (inside(sourceRow, sourceCol)) {
        const piece = board[sourceRow][sourceCol]
        if (piece) {
          if (colorOf(piece) === byColor) {
            const lower = piece.toLowerCase()
            if (lower === slider || lower === 'q') return true
          }
          break
        }
        sourceRow += dr
        sourceCol += dc
      }
    }
  }
  return false
}

export function findKing(board, color) {
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col]
      if (piece && colorOf(piece) === color && piece.toLowerCase() === 'k') return { row, col }
    }
  }
  return null
}

export function isInCheck(board, color) {
  const king = findKing(board, color)
  if (!king) return false
  return isSquareAttacked(board, king.row, king.col, color === 'w' ? 'b' : 'w')
}

export function applyChessMove(state, from, to, promotion = 'Q') {
  const piece = state.board[from.row]?.[from.col]
  if (!piece) return null
  const color = colorOf(piece)
  const legal = legalMoves(state, from.row, from.col)
  const move = legal.find((item) => item.row === to.row && item.col === to.col)
  if (!move) return null
  const next = cloneState(state)
  const target = next.board[to.row][to.col]
  next.board[from.row][from.col] = null
  next.board[to.row][to.col] = piece
  let captured = target
  if (move.enPassant) {
    const captureRow = color === 'w' ? to.row + 1 : to.row - 1
    captured = next.board[captureRow][to.col]
    next.board[captureRow][to.col] = null
  }
  if (move.castle === 'K') {
    const rookCol = 7
    next.board[to.row][5] = next.board[to.row][rookCol]
    next.board[to.row][rookCol] = null
  } else if (move.castle === 'Q') {
    const rookCol = 0
    next.board[to.row][3] = next.board[to.row][rookCol]
    next.board[to.row][rookCol] = null
  }
  if (move.promotion) {
    next.board[to.row][to.col] = color === 'w' ? promotion.toUpperCase() : promotion.toLowerCase()
  }
  if (piece.toLowerCase() === 'k') {
    if (color === 'w') {
      next.castling.wK = false
      next.castling.wQ = false
    } else {
      next.castling.bK = false
      next.castling.bQ = false
    }
  }
  if (piece.toLowerCase() === 'r') {
    if (color === 'w' && from.row === 7 && from.col === 0) next.castling.wQ = false
    if (color === 'w' && from.row === 7 && from.col === 7) next.castling.wK = false
    if (color === 'b' && from.row === 0 && from.col === 0) next.castling.bQ = false
    if (color === 'b' && from.row === 0 && from.col === 7) next.castling.bK = false
  }
  if (captured?.toLowerCase() === 'r') {
    if (target === 'R' && to.row === 7 && to.col === 0) next.castling.wQ = false
    if (target === 'R' && to.row === 7 && to.col === 7) next.castling.wK = false
    if (target === 'r' && to.row === 0 && to.col === 0) next.castling.bQ = false
    if (target === 'r' && to.row === 0 && to.col === 7) next.castling.bK = false
  }
  next.enPassant =
    piece.toLowerCase() === 'p' && Math.abs(to.row - from.row) === 2
      ? { row: (to.row + from.row) / 2, col: to.col }
      : null
  next.halfmove = piece.toLowerCase() === 'p' || captured ? 0 : state.halfmove + 1
  if (state.turn === 'b') next.fullmove = state.fullmove + 1
  next.turn = state.turn === 'w' ? 'b' : 'w'
  next.history.push({
    from,
    to,
    piece,
    captured: captured ?? null,
    promotion: move.promotion ? promotion.toUpperCase() : null,
    castle: move.castle ?? null,
    enPassant: Boolean(move.enPassant),
  })
  return next
}

export function legalMoves(state, row, col) {
  const piece = state.board[row]?.[col]
  if (!piece || colorOf(piece) !== state.turn) return []
  return pseudoMoves(state, row, col).filter((move) => {
    const next = cloneState(state)
    next.board[move.row][move.col] = next.board[row][col]
    next.board[row][col] = null
    if (move.enPassant) {
      const captureRow = colorOf(piece) === 'w' ? move.row + 1 : move.row - 1
      next.board[captureRow][move.col] = null
    }
    return !isInCheck(next.board, state.turn)
  })
}

export function allLegalMoves(state, color = state.turn) {
  const moves = []
  const turn = state.turn
  const view = color === turn ? state : { ...state, turn: color }
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      if (colorOf(view.board[row][col]) !== color) continue
      for (const move of legalMoves(view, row, col)) moves.push({ from: { row, col }, ...move })
    }
  }
  return moves
}

export function isCheckmate(state) {
  if (!isInCheck(state.board, state.turn)) return false
  return allLegalMoves(state).length === 0
}

export function isStalemate(state) {
  if (isInCheck(state.board, state.turn)) return false
  return allLegalMoves(state).length === 0
}

export function materialScore(board, color) {
  let score = 0
  for (const row of board) {
    for (const piece of row) {
      if (!piece || colorOf(piece) !== color) continue
      score += VALUE[piece.toLowerCase()] ?? 0
    }
  }
  return score
}

export function chooseChessMove(state, random = Math.random) {
  const moves = allLegalMoves(state)
  if (!moves.length) return null
  const color = state.turn
  let best = []
  let bestScore = -Infinity
  for (const move of moves) {
    const next = applyChessMove(state, move.from, move)
    if (!next) continue
    const own = materialScore(next.board, color) - materialScore(next.board, color === 'w' ? 'b' : 'w')
    const mobility = allLegalMoves(next, next.turn).length * 0.02
    const score = own + mobility + (move.capture ? 0.12 : 0)
    if (score > bestScore + 0.001) {
      bestScore = score
      best = [move]
    } else if (Math.abs(score - bestScore) <= 0.001) best.push(move)
  }
  return best[Math.floor(random() * best.length)] ?? moves[0]
}

export function chessStatus(state) {
  if (isCheckmate(state)) return { type: 'checkmate', winner: state.turn === 'w' ? 'b' : 'w' }
  if (isStalemate(state)) return { type: 'stalemate', winner: null }
  if (isInCheck(state.board, state.turn)) return { type: 'check', winner: null }
  return { type: 'playing', winner: null }
}
