import assert from 'node:assert/strict'
import test from 'node:test'
import { canonicalNames, opponentNameFor } from '../src/lib/names.js'

test('duplicate nicknames get stable numeric markers', () => {
  assert.deepEqual(canonicalNames(['小明', '小红', '小明']), ['小明（1）', '小红', '小明（2）'])
  assert.deepEqual(canonicalNames(['玩家', '玩家', '玩家']), ['玩家（1）', '玩家（2）', '玩家（3）'])
  assert.deepEqual(canonicalNames(['独行']), ['独行'])
  assert.equal(opponentNameFor('小明', '小明', true), '小明（2）')
  assert.equal(opponentNameFor('小明', '小明', false), '小明（1）')
})
