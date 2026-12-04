export const SIZE = 4

export function createEmptyBoard(size = SIZE) {
  return Array.from({ length: size }, () => Array(size).fill(0))
}

export function cloneBoard(board) {
  return board.map((row) => row.slice())
}

export function emptyCells(board) {
  const cells = []
  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board.length; col += 1) {
      if (!board[row][col]) cells.push({ row, col })
    }
  }
  return cells
}

export function addRandomTile(board, rng = Math.random) {
  const cells = emptyCells(board)
  if (!cells.length) return null
  const cell = cells[Math.floor(rng() * cells.length)]
  board[cell.row][cell.col] = rng() < 0.9 ? 2 : 4
  return cell
}

export function createGame(rng = Math.random) {
  const board = createEmptyBoard()
  addRandomTile(board, rng)
  addRandomTile(board, rng)
  return { board, score: 0 }
}

function moveLineLeft(line) {
  const values = line.filter((value) => value !== 0)
  const merged = []
  let gained = 0
  for (let i = 0; i < values.length; i += 1) {
    if (values[i] === values[i + 1]) {
      const value = values[i] * 2
      merged.push(value)
      gained += value
      i += 1
    } else {
      merged.push(values[i])
    }
  }
  while (merged.length < line.length) merged.push(0)
  return { line: merged, gained }
}

export function move(board, direction, rng = Math.random, spawn = true) {
  const size = board.length
  const next = createEmptyBoard(size)
  let gained = 0
  let moved = false

  const read = (row, col) => {
    if (direction === 'left') return board[row][col]
    if (direction === 'right') return board[row][size - 1 - col]
    if (direction === 'up') return board[col][row]
    return board[size - 1 - col][row]
  }

  const write = (row, col, value) => {
    if (direction === 'left') next[row][col] = value
    else if (direction === 'right') next[row][size - 1 - col] = value
    else if (direction === 'up') next[col][row] = value
    else next[size - 1 - col][row] = value
  }

  for (let row = 0; row < size; row += 1) {
    const line = []
    for (let col = 0; col < size; col += 1) line.push(read(row, col))
    const result = moveLineLeft(line)
    gained += result.gained
    for (let col = 0; col < size; col += 1) {
      write(row, col, result.line[col])
      const original = read(row, col)
      if (!moved && original !== result.line[col]) moved = true
    }
  }

  if (moved && spawn) addRandomTile(next, rng)
  return { board: next, moved, gained, score: gained }
}

export function maxTile(board) {
  return Math.max(...board.flat())
}

export function hasWon(board) {
  return maxTile(board) >= 2048
}

export function canMove(board) {
  const size = board.length
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!board[row][col]) return true
      if (col + 1 < size && board[row][col] === board[row][col + 1]) return true
      if (row + 1 < size && board[row][col] === board[row + 1][col]) return true
    }
  }
  return false
}

export const DIRECTIONS = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
  A: 'left',
  D: 'right',
  W: 'up',
  S: 'down',
}
