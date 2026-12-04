export const BOARD_SIZE = 10

export const FLEET = [
  { id: 1, name: '航母', en: 'CARRIER', size: 5 },
  { id: 2, name: '战列舰', en: 'BATTLESHIP', size: 4 },
  { id: 3, name: '巡洋舰', en: 'CRUISER', size: 3 },
  { id: 4, name: '潜艇', en: 'SUBMARINE', size: 3 },
  { id: 5, name: '驱逐舰', en: 'DESTROYER', size: 2 },
]

export function createEmptyGrid(fill = null) {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(fill))
}

export function shipCells(row, col, size, horizontal) {
  const cells = []
  for (let index = 0; index < size; index += 1) {
    const r = horizontal ? row : row + index
    const c = horizontal ? col + index : col
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return null
    cells.push({ row: r, col: c })
  }
  return cells
}

export function canPlace(board, cells) {
  return cells.every(({ row, col }) => board[row][col] === null)
}

export function createFleet(random = Math.random) {
  const board = createEmptyGrid()
  const ships = []
  for (const spec of FLEET) {
    let placed = false
    for (let attempt = 0; attempt < 400 && !placed; attempt += 1) {
      const horizontal = random() >= 0.5
      const row = Math.floor(random() * BOARD_SIZE)
      const col = Math.floor(random() * BOARD_SIZE)
      const cells = shipCells(row, col, spec.size, horizontal)
      if (!cells || !canPlace(board, cells)) continue
      for (const cell of cells) board[cell.row][cell.col] = spec.id
      ships.push({
        ...spec,
        cells,
        hits: 0,
        sunk: false,
      })
      placed = true
    }
    if (!placed) return createFleet(random)
  }
  return {
    board,
    ships,
    shots: createEmptyGrid(),
  }
}

export function fireAt(fleet, row, col) {
  if (!Number.isInteger(row) || !Number.isInteger(col)) return { ok: false, reason: '坐标不正确' }
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return { ok: false, reason: '超出海图' }
  if (fleet.shots[row][col] !== null) return { ok: false, reason: '这里已经开过火' }
  const shipId = fleet.board[row][col]
  if (!shipId) {
    fleet.shots[row][col] = 'miss'
    return { ok: true, hit: false, sunk: false, shipName: null, win: false }
  }
  const ship = fleet.ships.find((item) => item.id === shipId)
  fleet.shots[row][col] = 'hit'
  ship.hits += 1
  ship.sunk = ship.hits >= ship.size
  const win = allSunk(fleet)
  return { ok: true, hit: true, sunk: ship.sunk, shipName: ship.name, win }
}

export function allSunk(fleet) {
  return fleet.ships.every((ship) => ship.sunk)
}

export function remainingShips(fleet) {
  return fleet.ships.filter((ship) => !ship.sunk).length
}

export function shotCount(fleet) {
  return fleet.shots.flat().filter((value) => value !== null).length
}

export function randomShot(fleet, random = Math.random) {
  const options = []
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (fleet.shots[row][col] === null) options.push({ row, col })
    }
  }
  if (!options.length) return null
  return options[Math.floor(random() * options.length)]
}
