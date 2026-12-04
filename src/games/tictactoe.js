export const TIC_SIZE = 3
export const TIC_EMPTY = 0
export const TIC_X = 1
export const TIC_O = 2

export const TIC_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]

export const TIC_LEVELS = [
  { id: 'easy', label: '入门' },
  { id: 'normal', label: '进阶' },
  { id: 'hard', label: '大师' },
]

export function createBoard() {
  return Array(TIC_SIZE * TIC_SIZE).fill(TIC_EMPTY)
}

export function checkWin(board) {
  for (const line of TIC_LINES) {
    const [a, b, c] = line
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { player: board[a], line }
    }
  }
  return null
}

export function isFull(board) {
  return board.every((cell) => cell !== TIC_EMPTY)
}

export function validMoves(board) {
  return board.map((cell, index) => (cell === TIC_EMPTY ? index : -1)).filter((index) => index >= 0)
}

export function opponent(player) {
  return player === TIC_X ? TIC_O : TIC_X
}

function minimax(board, player, aiPlayer, depth = 0) {
  const win = checkWin(board)
  if (win) {
    if (win.player === aiPlayer) return { score: 10 - depth, move: null }
    return { score: depth - 10, move: null }
  }
  if (isFull(board)) return { score: 0, move: null }

  const moves = validMoves(board)
  let best = { score: player === aiPlayer ? -Infinity : Infinity, move: moves[0] }
  for (const move of moves) {
    board[move] = player
    const result = minimax(board, opponent(player), aiPlayer, depth + 1)
    board[move] = TIC_EMPTY
    if (player === aiPlayer) {
      if (result.score > best.score) best = { score: result.score, move }
    } else if (result.score < best.score) {
      best = { score: result.score, move }
    }
  }
  return best
}

export function chooseAIMove(board, player, difficulty = 'normal') {
  const moves = validMoves(board)
  if (!moves.length) return null
  if (difficulty === 'easy') return moves[Math.floor(Math.random() * moves.length)]

  if (difficulty === 'normal') {
    for (const move of moves) {
      const test = [...board]
      test[move] = player
      if (checkWin(test)) return move
      test[move] = opponent(player)
      if (checkWin(test)) return move
    }
    if (board[4] === TIC_EMPTY) return 4
    const corners = [0, 2, 6, 8].filter((index) => board[index] === TIC_EMPTY)
    if (corners.length) return corners[Math.floor(Math.random() * corners.length)]
    return moves[Math.floor(Math.random() * moves.length)]
  }

  const result = minimax([...board], player, player)
  return result.move ?? moves[0]
}

export function playerLabel(player) {
  return player === TIC_X ? 'X' : 'O'
}
