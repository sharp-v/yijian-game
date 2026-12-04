const TYPES = { K: 'K', A: 'A', E: 'E', H: 'H', R: 'R', C: 'C', P: 'P' }

const LAYOUTS = [
  {
    id: 'rook-horse-cannon',
    name: '车马炮联攻',
    desc: '红方车马炮配合，黑方只剩士象防守。',
    rows: [
      '..e.aka.e',
      '.........',
      '.........',
      '.........',
      '....P....',
      'R........',
      '.........',
      '..H.....C',
      '.........',
      '....K....',
    ],
  },
  {
    id: 'rook-pawn',
    name: '车兵残局',
    desc: '红方单车单兵，寻找破士入宫的机会。',
    rows: [
      '...aka...',
      '.........',
      '.........',
      '....p....',
      '....P....',
      'R........',
      '.........',
      '.........',
      '.........',
      '....K....',
    ],
  },
  {
    id: 'horse-cannon',
    name: '马炮争先',
    desc: '红方马炮配合，黑方士象残缺，考验做杀顺序。',
    rows: [
      '..e.aka.e',
      '.........',
      '.........',
      '.........',
      '....P....',
      '.........',
      '...H.....',
      '.....C...',
      '.........',
      '....K....',
    ],
  },
]

function parseRows(rows) {
  const board = Array.from({ length: 10 }, () => Array(9).fill(null))
  let serial = 0
  rows.forEach((line, row) => {
    line.split('').forEach((char, col) => {
      if (char === '.') return
      const type = TYPES[char.toUpperCase()]
      if (!type) return
      const side = char === char.toUpperCase() ? 'red' : 'black'
      board[row][col] = { id: `${side}-${type}-${serial++}`, type, side }
    })
  })
  return board
}

export const XIANGQI_ENDGAMES = LAYOUTS.map(({ id, name, desc, rows }) => ({
  id,
  name,
  desc,
  rows,
}))

export function createEndgameBoard(id) {
  const game = XIANGQI_ENDGAMES.find((item) => item.id === id) || XIANGQI_ENDGAMES[0]
  return parseRows(game.rows)
}
