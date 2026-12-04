import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createSolvedJigsaw,
  isJigsawSolved,
  jigsawProgress,
  puzzleTileOffset,
  shuffleJigsaw,
  swapJigsawTiles,
} from '../src/games/jigsaw.js'

test('jigsaw solved state and swaps', () => {
  const solved = createSolvedJigsaw(3)
  assert.deepEqual(solved, [0, 1, 2, 3, 4, 5, 6, 7, 8])
  assert.equal(isJigsawSolved(solved), true)
  assert.equal(jigsawProgress(solved), 1)
  const swapped = swapJigsawTiles(solved, 0, 4)
  assert.deepEqual(swapped, [4, 1, 2, 3, 0, 5, 6, 7, 8])
  assert.equal(isJigsawSolved(swapped), false)
  assert.equal(swapJigsawTiles(solved, 0, 0), solved)
})

test('jigsaw shuffle is a non-solved permutation', () => {
  for (const size of [3, 4, 5]) {
    const tiles = shuffleJigsaw(size, () => 0.37)
    assert.equal(tiles.length, size * size)
    assert.equal(new Set(tiles).size, size * size)
    assert.equal(isJigsawSolved(tiles), false)
    assert.ok(jigsawProgress(tiles) < 1)
  }
})

test('jigsaw tile offsets map the crop position', () => {
  assert.deepEqual(puzzleTileOffset(0, 3), { x: 0, y: 0 })
  assert.deepEqual(puzzleTileOffset(4, 3), { x: 50, y: 50 })
  assert.deepEqual(puzzleTileOffset(8, 3), { x: 100, y: 100 })
  assert.deepEqual(puzzleTileOffset(15, 4), { x: 100, y: 100 })
})
