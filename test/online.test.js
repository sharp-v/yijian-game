import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeOnlineOptions } from '../src/lib/online-options.js'

test('online options normalize time limits and undo switch', () => {
  assert.deepEqual(normalizeOnlineOptions({ moveSeconds: 30, gameSeconds: 600, allowUndo: false }), {
    moveSeconds: 30,
    gameSeconds: 600,
    allowUndo: false,
    mahjongVariant: 'tuiduhu',
  })
  assert.deepEqual(normalizeOnlineOptions({ moveSeconds: 45, gameSeconds: 601, allowUndo: true }), {
    moveSeconds: 0,
    gameSeconds: 0,
    allowUndo: true,
    mahjongVariant: 'tuiduhu',
  })
  assert.equal(normalizeOnlineOptions({}).allowUndo, true)
  assert.equal(normalizeOnlineOptions({ mahjongVariant: 'sichuan' }).mahjongVariant, 'sichuan')
  assert.equal(normalizeOnlineOptions({ mahjongVariant: 'bad' }).mahjongVariant, 'tuiduhu')
})
