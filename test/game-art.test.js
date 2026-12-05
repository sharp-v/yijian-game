import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { games } from '../src/data/games.js'

const artSource = readFileSync(new URL('../src/components/GameArt.vue', import.meta.url), 'utf8')

test('every lobby game has a GameArt cover branch', () => {
  const missing = games.filter((game) => !artSource.includes(`id === '${game.id}'`)).map((game) => game.id)
  assert.deepEqual(missing, [])
  assert.equal(games.length, 27)
})
