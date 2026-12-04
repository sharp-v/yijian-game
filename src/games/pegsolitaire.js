export const PEG_SIZE = 7
export const PEG_CENTER = Math.floor(PEG_SIZE / 2)

export function isPegHole(row, col) {
  if (row < 0 || row >= PEG_SIZE || col < 0 || col >= PEG_SIZE) return false
  return (row >= 2 && row <= 4) || (col >= 2 && col <= 4)
}

export function createPegBoard({ emptyCenter = true } = {}) {
  const board = Array.from({ length: PEG_SIZE }, (_, row) =>
    Array.from({ length: PEG_SIZE }, (_, col) => (isPegHole(row, col) ? 1 : null)),
  )
  if (emptyCenter) board[PEG_CENTER][PEG_CENTER] = 0
  return board
}

export function pegCount(board) {
  return board.flat().filter((value) => value === 1).length
}

export function isPegSolved(board) {
  return pegCount(board) === 1
}

export function validPegMoves(board) {
  const moves = []
  const directions = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]
  for (let row = 0; row < PEG_SIZE; row += 1) {
    for (let col = 0; col < PEG_SIZE; col += 1) {
      if (board[row][col] !== 1) continue
      for (const [dr, dc] of directions) {
        const overRow = row + dr
        const overCol = col + dc
        const toRow = row + dr * 2
        const toCol = col + dc * 2
        if (!isPegHole(toRow, toCol)) continue
        if (board[overRow]?.[overCol] !== 1) continue
        if (board[toRow][toCol] !== 0) continue
        moves.push({ from: { row, col }, over: { row: overRow, col: overCol }, to: { row: toRow, col: toCol } })
      }
    }
  }
  return moves
}

export function pegJump(board, move) {
  const next = board.map((row) => row.slice())
  next[move.from.row][move.from.col] = 0
  next[move.over.row][move.over.col] = 0
  next[move.to.row][move.to.col] = 1
  return next
}

export function pegMovesFrom(board, row, col) {
  return validPegMoves(board).filter((move) => move.from.row === row && move.from.col === col)
}
