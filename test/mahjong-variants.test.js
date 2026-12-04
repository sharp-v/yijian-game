import assert from 'node:assert/strict'
import test from 'node:test'
import { MAHJONG_VARIANTS, createGame } from '../src/games/mahjong.js'

function totalTiles(game) {
  return game.wall.length
    + game.hands.reduce((total, hand) => total + hand.length, 0)
    + (game.flowers?.flat().length ?? 0)
}

test('Mahjong variants use different tile sets and rules', () => {
  const tuiduhu = createGame(Math.random, 'tuiduhu')
  assert.equal(tuiduhu.variant, 'tuiduhu')
  assert.equal(totalTiles(tuiduhu), 136)
  assert.deepEqual(tuiduhu.missingSuit, [null, null, null, null])

  const sichuan = createGame(Math.random, 'sichuan')
  assert.equal(sichuan.variant, 'sichuan')
  assert.equal(totalTiles(sichuan), 108)
  assert.equal(sichuan.wall.every((tile) => tile.suit !== 'z'), true)
  assert.equal(sichuan.hands.every((hand) => hand.every((tile) => tile.suit !== 'z')), true)
  assert.equal(sichuan.missingSuit.every((suit) => ['m', 'p', 's'].includes(suit)), true)

  const guobiao = createGame(Math.random, 'guobiao')
  assert.equal(guobiao.variant, 'guobiao')
  assert.equal(totalTiles(guobiao), 144)
  assert.equal(MAHJONG_VARIANTS.guobiao.scoring, 'guobiao')
  assert.equal(MAHJONG_VARIANTS.guobiao.flowers, true)
  assert.equal(MAHJONG_VARIANTS.sichuan.allowChi, false)
})
