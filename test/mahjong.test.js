import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chiOptions,
  createGame,
  createFlowerTiles,
  createTileSet,
  discardTile,
  getClaimOptions,
  getSelfOptions,
  getWaitingTiles,
  isWinningHand,
  resolveClaims,
  respondClaim,
  selfGang,
  selfHu,
  sortTiles,
  tileLabel,
} from '../src/games/mahjong.js'

function tiles() {
  return createTileSet()
}

function tileAt(all, suit, rank, copy = 0) {
  return all.find((tile) => tile.suit === suit && tile.rank === rank && tile.id.endsWith(`-${copy}`))
}

test('mahjong has 136 tiles and deals 14/13/13/13', () => {
  const all = createTileSet()
  assert.equal(all.length, 136)
  assert.equal(new Set(all.map((tile) => tile.id)).size, 136)
  const game = createGame()
  assert.deepEqual(game.hands.map((hand) => hand.length), [14, 13, 13, 13])
  assert.equal(game.wall.length, 83)
  assert.equal(game.dealer, 0)
})

test('mahjong recognises standard and seven-pairs winning hands', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const standard = [
    t('m', 1), t('m', 2), t('m', 3),
    t('m', 4), t('m', 5), t('m', 6),
    t('p', 7), t('p', 8), t('p', 9),
    t('s', 2), t('s', 3), t('s', 4),
    t('z', 5), t('z', 5, 1),
  ]
  assert.equal(isWinningHand(standard), true)
  assert.equal(isWinningHand(standard, 1), false)

  const pairs = [
    t('m', 1), t('m', 1, 1), t('m', 2), t('m', 2, 1),
    t('p', 3), t('p', 3, 1), t('p', 4), t('p', 4, 1),
    t('s', 5), t('s', 5, 1), t('s', 6), t('s', 6, 1),
    t('z', 7), t('z', 7, 1),
  ]
  assert.equal(isWinningHand(pairs), true)

  const invalid = standard.slice(0, 13)
  assert.equal(isWinningHand(invalid), false)
})

test('mahjong exposes chi combinations only for the next player', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const hand = [t('m', 1), t('m', 2), t('m', 4), t('p', 9)]
  const options = chiOptions(hand, t('m', 3))
  assert.equal(options.length, 2)
  assert.deepEqual(options.map((option) => option.map((tile) => tile.rank).sort()), [[1, 2], [2, 4]])
  assert.deepEqual(chiOptions(hand, t('z', 1)), [])
})

test('mahjong peng claim removes the discard and changes turn', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const p0 = [
    t('m', 1), t('m', 2), t('m', 3), t('m', 4), t('m', 5),
    t('m', 6), t('m', 7), t('m', 8), t('m', 9), t('p', 1),
    t('p', 2), t('p', 3), t('p', 4), t('p', 5),
  ]
  const p1 = [
    t('m', 1, 1), t('m', 1, 2), t('m', 2, 1), t('m', 2, 2),
    t('p', 6), t('p', 7), t('p', 8), t('s', 1), t('s', 2),
    t('s', 3), t('z', 1), t('z', 2), t('z', 3),
  ]
  const game = {
    phase: 'discard',
    turn: 0,
    dealer: 0,
    wall: [t('z', 4, 1)],
    hands: [sortTiles(p0), sortTiles(p1), [t('z', 7, 2)], [t('z', 6, 1)]],
    melds: [[], [], [], []],
    discards: [],
    lastDiscard: null,
    lastDraw: null,
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
  }
  const discard = p0.find((tile) => tile.suit === 'm' && tile.rank === 1)
  const outcome = discardTile(game, 0, discard.id)
  assert.equal(outcome.claimed, true)
  assert.equal(game.phase, 'claim')
  const claim = game.claimWindow.eligible.find((entry) => entry.player === 1)
  assert.equal(claim.peng, true)

  const response = respondClaim(game, 1, { type: 'peng' })
  assert.equal(response.allResponded, true)
  const resolved = resolveClaims(game)
  assert.equal(resolved.resolved, 'peng')
  assert.equal(game.turn, 1)
  assert.equal(game.phase, 'discard')
  assert.equal(game.melds[1].length, 1)
  assert.equal(game.melds[1][0].type, 'peng')
  assert.equal(game.melds[1][0].tiles.filter((tile) => tile.rank === 1).length, 3)
  assert.equal(game.discards.length, 0)
})

test('mahjong cannot claim while still holding missing-suit tiles', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const p0 = [
    t('m', 1), t('m', 2), t('m', 3), t('m', 4), t('m', 5),
    t('m', 6), t('m', 7), t('m', 8), t('m', 9), t('p', 1),
    t('p', 2), t('p', 3), t('p', 4), t('p', 5),
  ]
  const p1 = [
    t('m', 1, 1), t('m', 1, 2), t('m', 2, 1), t('m', 2, 2),
    t('p', 6), t('p', 7), t('p', 8), t('s', 1), t('s', 2),
    t('s', 3), t('z', 1), t('z', 2), t('z', 3),
  ]
  const game = {
    phase: 'discard',
    turn: 0,
    dealer: 0,
    wall: [t('z', 4, 1)],
    hands: [sortTiles(p0), sortTiles(p1), [t('z', 7, 2)], [t('z', 6, 1)]],
    melds: [[], [], [], []],
    discards: [],
    lastDiscard: null,
    lastDraw: null,
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
    missingSuit: ['s', 's', 's', 's'],
  }
  const outcome = discardTile(game, 0, t('m', 1).id)
  assert.equal(outcome.claimed, false)
  assert.equal(game.phase, 'discard')
  assert.equal(game.claimWindow, null)
})

test('mahjong self draw can finish a hand', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const hand = [
    t('m', 1), t('m', 2), t('m', 3),
    t('m', 4), t('m', 5), t('m', 6),
    t('p', 7), t('p', 8), t('p', 9),
    t('s', 2), t('s', 3), t('s', 4),
    t('z', 5), t('z', 5, 1),
  ]
  const game = {
    phase: 'discard',
    turn: 0,
    wall: [],
    hands: [hand, [], [], []],
    melds: [[], [], [], []],
    discards: [],
    lastDraw: hand[13],
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
  }
  const result = selfHu(game, 0)
  assert.equal(result.ok, true)
  assert.equal(game.phase, 'finished')
  assert.equal(game.winner, 0)
  assert.equal(game.winType, 'self-draw')
  assert.equal(game.result.selfDraw, true)
  assert.match(game.result.label, /自摸/)
  assert.ok(game.result.score >= 2)
})

test('mahjong chi claim accepts a selected sequence', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const p0 = [
    t('m', 3), t('p', 1), t('p', 2), t('p', 4), t('p', 5),
    t('p', 6), t('p', 7), t('p', 8), t('s', 1), t('s', 2),
    t('s', 3), t('z', 1), t('z', 2), t('z', 3),
  ]
  const p1 = [
    t('m', 1), t('m', 2), t('p', 9), t('p', 9, 1), t('s', 4),
    t('s', 5), t('s', 6), t('z', 4), t('z', 4, 1), t('z', 5),
    t('z', 6), t('z', 7), t('z', 7, 1),
  ]
  const game = {
    phase: 'discard',
    turn: 0,
    dealer: 0,
    wall: [t('s', 7)],
    hands: [sortTiles(p0), sortTiles(p1), [], []],
    melds: [[], [], [], []],
    discards: [],
    lastDiscard: null,
    lastDraw: null,
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
  }
  const outcome = discardTile(game, 0, t('m', 3).id)
  assert.equal(outcome.claimed, true)
  const entry = game.claimWindow.eligible.find((item) => item.player === 1)
  assert.equal(entry.chi.length, 1)
  const option = entry.chi[0]
  const response = respondClaim(game, 1, { type: 'chi', tiles: option })
  assert.equal(response.allResponded, true)
  const resolved = resolveClaims(game)
  assert.equal(resolved.resolved, 'chi')
  assert.equal(game.melds[1][0].type, 'chi')
  assert.equal(game.melds[1][0].tiles.length, 3)
  assert.equal(game.phase, 'discard')
  assert.equal(game.turn, 1)
})

test('mahjong concealed gang accepts a tile id and draws a replacement', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const hand = [
    t('m', 1), t('m', 1, 1), t('m', 1, 2), t('m', 1, 3),
    t('m', 2), t('m', 3), t('m', 4), t('m', 5), t('m', 6),
    t('p', 1), t('p', 2), t('p', 3), t('z', 1), t('z', 2),
  ]
  const game = {
    phase: 'discard',
    turn: 0,
    wall: [t('s', 9)],
    hands: [sortTiles(hand), [], [], []],
    melds: [[], [], [], []],
    discards: [],
    lastDraw: null,
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
  }
  const result = selfGang(game, 0, t('m', 1).id, 'concealed')
  assert.equal(result.ok, true)
  assert.equal(game.melds[0].length, 1)
  assert.equal(game.melds[0][0].type, 'gang')
  assert.equal(game.melds[0][0].tiles.length, 4)
  assert.equal(game.hands[0].length, 11)
  assert.equal(game.wall.length, 0)
})

test('mahjong added gang promotes a peng using a hand tile id', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const pengTile = t('m', 1)
  const extra = t('m', 1, 3)
  const game = {
    phase: 'discard',
    turn: 0,
    wall: [t('s', 9)],
    hands: [[extra, t('p', 2), t('p', 3), t('p', 4), t('s', 2)], [], [], []],
    melds: [[{ type: 'peng', tiles: [pengTile, t('m', 1, 1), t('m', 1, 2)] }], [], [], []],
    discards: [],
    lastDraw: null,
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
  }
  const options = getSelfOptions(game)
  assert.equal(options.gangs.length, 1)
  assert.equal(options.gangs[0].type, 'added')
  assert.equal(options.gangs[0].tile.id, extra.id)
  const result = selfGang(game, 0, extra.id, 'added')
  assert.equal(result.ok, true)
  assert.equal(game.melds[0][0].type, 'gang')
  assert.equal(game.melds[0][0].tiles.length, 4)
  assert.equal(game.hands[0].some((tile) => tile.id === extra.id), false)
})

test('mahjong labels honor and suited tiles', () => {
  const all = tiles()
  assert.equal(tileLabel(tileAt(all, 'z', 1)), '东')
  assert.equal(tileLabel(tileAt(all, 'm', 9)), '9万')
})

test('dealer rotates and waiting tiles list remaining copies', () => {
  const game = createGame(() => 0.25, 'tuiduhu', 2)
  assert.equal(game.dealer, 2)
  assert.equal(game.turn, 2)
  assert.equal(game.hands[2].length, 14)
  assert.equal(game.hands[0].length, 13)

  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const hand = [
    t('m', 1), t('m', 2), t('m', 3),
    t('m', 4), t('m', 5), t('m', 6),
    t('p', 1), t('p', 2), t('p', 3),
    t('p', 7), t('p', 7, 1), t('p', 7, 2),
    t('p', 2, 1),
  ]
  const waits = getWaitingTiles(hand)
  assert.ok(waits.some((tile) => tile.suit === 'p' && tile.rank === 2))
  assert.ok(waits.every((tile) => tile.remaining >= 1 && tile.label))
})

test('simple scoring adds flush and all-triplet fan labels', () => {
  const all = tiles()
  const t = (suit, rank, copy = 0) => tileAt(all, suit, rank, copy)
  const hand = [
    t('m', 1), t('m', 2), t('m', 3),
    t('m', 4), t('m', 5), t('m', 6),
    t('m', 7), t('m', 8), t('m', 9),
    t('m', 1, 1), t('m', 1, 2), t('m', 1, 3),
    t('m', 2, 1), t('m', 2, 2),
  ]
  const game = {
    phase: 'discard',
    turn: 0,
    wall: [],
    hands: [hand, [], [], []],
    melds: [[], [], [], []],
    discards: [],
    lastDraw: hand[13],
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
  }
  assert.equal(selfHu(game, 0).ok, true)
  assert.match(game.result.label, /清一色/)
  assert.ok(game.result.fan >= 4)
})

test('guobiao flowers stay out of hands and auto-replace from wall', () => {
  const flowers = createFlowerTiles()
  assert.equal(flowers.length, 8)
  assert.equal(new Set(flowers.map((tile) => tile.id)).size, 8)
  assert.equal(tileLabel(flowers[0]), '梅')

  const game = createGame(() => 0.3, 'guobiao', 0)
  assert.ok(game.flowers.flat().length <= 8)
  assert.equal(game.flowers.flat().length + game.wall.length, 91)
  for (const hand of game.hands) assert.equal(hand.some((tile) => tile.flower), false)
  assert.equal(game.variant, 'guobiao')
})
