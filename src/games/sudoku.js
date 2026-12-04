export const SUDOKU_SIZE = 9

export const SUDOKU_LEVELS = [
  { id: 'easy', label: '入门', givens: 42 },
  { id: 'normal', label: '进阶', givens: 34 },
  { id: 'hard', label: '困难', givens: 28 },
]

export function emptyBoard() {
  return Array.from({ length: SUDOKU_SIZE }, () => Array(SUDOKU_SIZE).fill(0))
}

export function cloneBoard(board) {
  return board.map((row) => row.slice())
}

function shuffled(list, rng) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function createSolvedBoard(rng = Math.random) {
  const base = 3
  const side = 9
  const numbers = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)
  const rows = []
  for (let group = 0; group < base; group += 1) {
    const groupRows = shuffled([0, 1, 2], rng)
    for (const row of groupRows) rows.push(group * base + row)
  }
  const cols = []
  for (let group = 0; group < base; group += 1) {
    const groupCols = shuffled([0, 1, 2], rng)
    for (const col of groupCols) cols.push(group * base + col)
  }
  return rows.map((row) =>
    cols.map((col) => numbers[(base * (row % base) + Math.floor(row / base) + col) % side]),
  )
}

export function candidates(board, row, col) {
  if (board[row][col]) return []
  const used = new Set(board[row])
  for (let r = 0; r < SUDOKU_SIZE; r += 1) used.add(board[r][col])
  const startRow = Math.floor(row / 3) * 3
  const startCol = Math.floor(col / 3) * 3
  for (let r = startRow; r < startRow + 3; r += 1) {
    for (let c = startCol; c < startCol + 3; c += 1) used.add(board[r][c])
  }
  const result = []
  for (let value = 1; value <= 9; value += 1) if (!used.has(value)) result.push(value)
  return result
}

function findBestEmpty(board) {
  let best = null
  let bestCount = 10
  for (let row = 0; row < SUDOKU_SIZE; row += 1) {
    for (let col = 0; col < SUDOKU_SIZE; col += 1) {
      if (board[row][col]) continue
      const options = candidates(board, row, col)
      if (options.length < bestCount) {
        bestCount = options.length
        best = { row, col, options }
        if (bestCount <= 1) return best
      }
    }
  }
  return best
}

function countSolutionsInner(board, limit) {
  const next = findBestEmpty(board)
  if (!next) return 1
  if (!next.options.length) return 0
  let count = 0
  for (const value of next.options) {
    board[next.row][next.col] = value
    count += countSolutionsInner(board, limit - count)
    board[next.row][next.col] = 0
    if (count >= limit) break
  }
  return count
}

export function countSolutions(puzzle, limit = 2) {
  return countSolutionsInner(cloneBoard(puzzle), limit)
}

function solveInner(board) {
  const next = findBestEmpty(board)
  if (!next) return true
  for (const value of next.options) {
    board[next.row][next.col] = value
    if (solveInner(board)) return true
    board[next.row][next.col] = 0
  }
  return false
}

export function solveBoard(puzzle) {
  const board = cloneBoard(puzzle)
  return solveInner(board) ? board : null
}

export function generatePuzzle(difficulty = 'normal', rng = Math.random) {
  const level = SUDOKU_LEVELS.find((item) => item.id === difficulty) ?? SUDOKU_LEVELS[1]
  const solved = createSolvedBoard(rng)
  const puzzle = cloneBoard(solved)
  const positions = shuffled(
    Array.from({ length: SUDOKU_SIZE * SUDOKU_SIZE }, (_, index) => index),
    rng,
  )
  let givens = SUDOKU_SIZE * SUDOKU_SIZE
  for (const position of positions) {
    if (givens <= level.givens) break
    const row = Math.floor(position / SUDOKU_SIZE)
    const col = position % SUDOKU_SIZE
    const backup = puzzle[row][col]
    puzzle[row][col] = 0
    if (countSolutions(puzzle, 2) !== 1) {
      puzzle[row][col] = backup
    } else {
      givens -= 1
    }
  }
  return { puzzle, solution: solved, givens }
}

export function findConflicts(board) {
  const conflicts = new Set()
  const markDuplicates = (cells) => {
    const seen = new Map()
    for (const { row, col, value } of cells) {
      if (!value) continue
      if (!seen.has(value)) seen.set(value, [])
      seen.get(value).push({ row, col })
    }
    for (const group of seen.values()) {
      if (group.length > 1) {
        for (const cell of group) conflicts.add(`${cell.row}-${cell.col}`)
      }
    }
  }

  for (let index = 0; index < SUDOKU_SIZE; index += 1) {
    markDuplicates(
      Array.from({ length: SUDOKU_SIZE }, (_, col) => ({
        row: index,
        col,
        value: board[index][col],
      })),
    )
    markDuplicates(
      Array.from({ length: SUDOKU_SIZE }, (_, row) => ({
        row,
        col: index,
        value: board[row][index],
      })),
    )
  }
  for (let boxRow = 0; boxRow < 3; boxRow += 1) {
    for (let boxCol = 0; boxCol < 3; boxCol += 1) {
      const cells = []
      for (let row = boxRow * 3; row < boxRow * 3 + 3; row += 1) {
        for (let col = boxCol * 3; col < boxCol * 3 + 3; col += 1) {
          cells.push({ row, col, value: board[row][col] })
        }
      }
      markDuplicates(cells)
    }
  }
  return conflicts
}

export function isSolved(board) {
  for (let row = 0; row < SUDOKU_SIZE; row += 1) {
    for (let col = 0; col < SUDOKU_SIZE; col += 1) {
      if (!board[row][col]) return false
    }
  }
  return findConflicts(board).size === 0
}

export function formatSudokuTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}
