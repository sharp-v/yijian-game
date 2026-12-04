export const PUZZLE_SIZE = 4
export const PUZZLE_TILES = PUZZLE_SIZE * PUZZLE_SIZE

export function solvedPuzzle() {
  return Array.from({ length: PUZZLE_TILES }, (_, index) => (index + 1) % PUZZLE_TILES)
}

export function blankIndex(tiles) {
  return tiles.indexOf(0)
}

export function isSolved(tiles) {
  return tiles.every((tile, index) => tile === (index + 1) % PUZZLE_TILES)
}

export function movableIndexes(tiles) {
  const blank = blankIndex(tiles)
  const row = Math.floor(blank / PUZZLE_SIZE)
  const col = blank % PUZZLE_SIZE
  const indexes = []
  if (row > 0) indexes.push(blank - PUZZLE_SIZE)
  if (row < PUZZLE_SIZE - 1) indexes.push(blank + PUZZLE_SIZE)
  if (col > 0) indexes.push(blank - 1)
  if (col < PUZZLE_SIZE - 1) indexes.push(blank + 1)
  return indexes
}

export function moveTile(tiles, index) {
  if (!movableIndexes(tiles).includes(index)) return null
  const next = [...tiles]
  const blank = blankIndex(next)
  ;[next[blank], next[index]] = [next[index], next[blank]]
  return next
}

export function shufflePuzzle(rng = Math.random, steps = 220) {
  let tiles = solvedPuzzle()
  let previous = -1
  for (let i = 0; i < steps; i += 1) {
    const options = movableIndexes(tiles).filter((index) => index !== previous)
    const index = options[Math.floor(rng() * options.length)]
    previous = blankIndex(tiles)
    tiles = moveTile(tiles, index)
  }
  return isSolved(tiles) ? shufflePuzzle(rng, steps) : tiles
}

export function puzzleProgress(tiles) {
  if (!tiles.length) return 0
  return tiles.filter((tile, index) => tile !== 0 && tile === (index + 1) % PUZZLE_TILES).length / (PUZZLE_TILES - 1)
}

export function formatPuzzleTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}
