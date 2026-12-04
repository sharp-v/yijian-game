export const TETRIS_COLS = 10
export const TETRIS_ROWS = 20

export const TETROMINOES = {
  I: {
    color: '#8fd6c2',
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },
  O: {
    color: '#e8c07a',
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  T: {
    color: '#b6a4e0',
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  S: {
    color: '#9fd0a8',
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
  },
  Z: {
    color: '#e58c78',
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  },
  J: {
    color: '#8fb8d8',
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  L: {
    color: '#e2b96f',
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
}

export const TETRIS_TYPES = Object.keys(TETROMINOES)

export function emptyBoard() {
  return Array.from({ length: TETRIS_ROWS }, () => Array(TETRIS_COLS).fill(0))
}

export function rotateMatrix(matrix, direction = 1) {
  const size = matrix.length
  const result = Array.from({ length: size }, () => Array(size).fill(0))
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (direction > 0) result[x][size - 1 - y] = matrix[y][x]
      else result[size - 1 - x][y] = matrix[y][x]
    }
  }
  return result
}

function shuffledBag(rng) {
  const bag = [...TETRIS_TYPES]
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  return bag
}

function pullType(game) {
  if (!game.bag.length) game.bag = shuffledBag(game.rng)
  return game.bag.pop()
}

function fillNext(game) {
  while (game.next.length < 3) game.next.push(pullType(game))
}

export function spawnPiece(type, x = 3, y = 0) {
  const shape = TETROMINOES[type] ?? TETROMINOES.T
  return {
    type,
    matrix: shape.matrix.map((row) => [...row]),
    color: shape.color,
    x,
    y,
  }
}

export function createGame(rng = Math.random) {
  const game = {
    rng,
    board: emptyBoard(),
    bag: [],
    next: [],
    active: null,
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    pieces: 0,
    over: false,
    paused: false,
  }
  fillNext(game)
  const type = game.next.shift()
  fillNext(game)
  game.active = spawnPiece(type)
  game.pieces = 1
  if (collides(game.board, game.active)) game.over = true
  return game
}

export function collides(board, piece) {
  if (!piece) return true
  for (let y = 0; y < piece.matrix.length; y += 1) {
    for (let x = 0; x < piece.matrix[y].length; x += 1) {
      if (!piece.matrix[y][x]) continue
      const bx = piece.x + x
      const by = piece.y + y
      if (bx < 0 || bx >= TETRIS_COLS || by >= TETRIS_ROWS) return true
      if (by >= 0 && board[by][bx]) return true
    }
  }
  return false
}

export function move(game, dx, dy) {
  if (!game.active || game.over || game.paused) return false
  const next = { ...game.active, x: game.active.x + dx, y: game.active.y + dy }
  if (collides(game.board, next)) return false
  game.active = next
  return true
}

export function rotate(game, direction = 1) {
  if (!game.active || game.over || game.paused) return false
  const matrix = rotateMatrix(game.active.matrix, direction)
  for (const kick of [0, -1, 1, -2, 2]) {
    const next = { ...game.active, matrix, x: game.active.x + kick }
    if (!collides(game.board, next)) {
      game.active = next
      return true
    }
  }
  return false
}

export function ghostY(game) {
  if (!game.active) return 0
  let y = game.active.y
  while (!collides(game.board, { ...game.active, y: y + 1 })) y += 1
  return y
}

export function lockPiece(game) {
  if (!game.active) return { locked: false, cleared: 0 }
  const piece = game.active
  for (let y = 0; y < piece.matrix.length; y += 1) {
    for (let x = 0; x < piece.matrix[y].length; x += 1) {
      if (!piece.matrix[y][x]) continue
      const bx = piece.x + x
      const by = piece.y + y
      if (by >= 0) game.board[by][bx] = piece.type
    }
  }
  const cleared = game.board.filter((row) => row.every(Boolean)).length
  game.board = game.board.filter((row) => !row.every(Boolean))
  while (game.board.length < TETRIS_ROWS) game.board.unshift(Array(TETRIS_COLS).fill(0))
  if (cleared) {
    game.lines += cleared
    game.score += [0, 100, 300, 500, 800][cleared] * game.level
    game.level = 1 + Math.floor(game.lines / 10)
  }
  game.active = null
  fillNext(game)
  const type = game.next.shift()
  fillNext(game)
  game.active = spawnPiece(type)
  game.pieces += 1
  game.canHold = true
  if (collides(game.board, game.active)) game.over = true
  return { locked: true, cleared }
}

export function softDrop(game) {
  if (!game.active || game.over) return false
  if (!move(game, 0, 1)) {
    lockPiece(game)
    return false
  }
  game.score += 1
  return true
}

export function hardDrop(game) {
  if (!game.active || game.over || game.paused) return null
  let distance = 0
  while (move(game, 0, 1)) distance += 1
  game.score += distance * 2
  const result = lockPiece(game)
  return { distance, ...result }
}

export function holdPiece(game) {
  if (!game.active || game.over || game.paused || !game.canHold) return false
  const currentType = game.active.type
  const heldType = game.hold
  game.hold = currentType
  if (heldType) {
    game.active = spawnPiece(heldType)
  } else {
    fillNext(game)
    const type = game.next.shift()
    fillNext(game)
    game.active = spawnPiece(type)
  }
  game.canHold = false
  if (collides(game.board, game.active)) game.over = true
  return true
}

export function togglePause(game) {
  if (game.over) return false
  game.paused = !game.paused
  return game.paused
}

export function dropInterval(level) {
  return Math.max(90, 760 - (level - 1) * 68)
}

export function getDropInterval(game) {
  return dropInterval(game.level)
}

export function boardCellColor(type) {
  return TETROMINOES[type]?.color ?? '#8fd6c2'
}
