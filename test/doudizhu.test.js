import test from 'node:test'
import assert from 'node:assert/strict'
import {
  beats,
  cardLabel,
  choosePlay,
  classify,
  createDeck,
  createGame,
  deal,
  decideBid,
  decideDouble,
  generateAllPlays,
  getMultiplier,
  getPlayableOptions,
  passTurn,
  placeBid,
  placeDouble,
  playCards,
  remainingRankCounts,
  sortCards,
} from '../src/games/doudizhu.js'

function makeCards(specs) {
  const deck = createDeck()
  const used = new Set()
  return specs.map(([rank, suit = 0]) => {
    const wantedSuit = rank >= 16 ? null : suit
    const card = deck.find((item) => item.rank === rank && item.suit === wantedSuit && !used.has(item.id))
    assert.ok(card, `missing card ${rank}-${suit}`)
    used.add(card.id)
    return card
  })
}

function combo(specs) {
  return classify(makeCards(specs))
}

test('deck contains 54 unique cards and a deal splits 17/17/17/3', () => {
  const deck = createDeck()
  assert.equal(deck.length, 54)
  assert.equal(new Set(deck.map((card) => card.id)).size, 54)
  const { hands, bottom } = deal(() => 0.5)
  assert.deepEqual(hands.map((hand) => hand.length), [17, 17, 17])
  assert.equal(bottom.length, 3)
  assert.equal(new Set([...hands.flat(), ...bottom].map((card) => card.id)).size, 54)
})

test('all standard combinations are classified', () => {
  assert.equal(combo([[3], [3, 1]]).type, 'pair')
  assert.equal(combo([[3], [3, 1], [3, 2]]).type, 'triple')
  assert.equal(combo([[3], [3, 1], [3, 2], [4]]).type, 'triple_single')
  assert.equal(combo([[3], [3, 1], [3, 2], [4], [4, 1]]).type, 'triple_pair')
  assert.equal(combo([[3], [4], [5], [6], [7]]).type, 'straight')
  assert.equal(combo([[3], [3, 1], [4], [4, 1], [5], [5, 1]]).type, 'double_straight')
  assert.equal(combo([[3], [3, 1], [3, 2], [4], [4, 1], [4, 2]]).type, 'airplane')
  assert.equal(
    combo([[3], [3, 1], [3, 2], [4], [4, 1], [4, 2], [5], [6]]).type,
    'airplane_single',
  )
  assert.equal(
    combo([[3], [3, 1], [3, 2], [4], [4, 1], [4, 2], [5], [5, 1], [6], [6, 1]]).type,
    'airplane_pair',
  )
  assert.equal(combo([[3], [3, 1], [3, 2], [3, 3], [4], [5]]).type, 'four_two_single')
  assert.equal(
    combo([[3], [3, 1], [3, 2], [3, 3], [4], [4, 1], [5], [5, 1]]).type,
    'four_two_pair',
  )
  assert.equal(combo([[3], [3, 1], [3, 2], [3, 3]]).type, 'bomb')
  assert.equal(combo([[16], [17]]).type, 'rocket')
})

test('invalid combinations are rejected', () => {
  assert.equal(combo([[3], [4]]), null)
  assert.equal(combo([[3], [4], [5], [6]]), null)
  assert.equal(combo([[3], [4], [5], [6], [7], [8], [9], [10], [11], [12], [13], [14], [15]]), null)
  assert.equal(combo([[3], [3, 1], [3, 2], [5], [5, 1], [5, 2]]), null)
  assert.equal(combo([[3], [3, 1], [3, 2], [3, 3], [4], [5], [6]]), null)
  assert.equal(combo([[3], [3, 1], [3, 2], [4], [4, 1], [4, 2], [5]]), null)
})

test('beats respects type, length, bombs and rocket', () => {
  const pair3 = combo([[3], [3, 1]])
  const pair4 = combo([[4], [4, 1]])
  const single = combo([[14]])
  const straight5 = combo([[3], [4], [5], [6], [7]])
  const straight6 = combo([[3], [4], [5], [6], [7], [8]])
  const straight5High = combo([[4], [5], [6], [7], [8]])
  const bomb = combo([[3], [3, 1], [3, 2], [3, 3]])
  const bomb2 = combo([[4], [4, 1], [4, 2], [4, 3]])
  const rocket = combo([[16], [17]])

  assert.equal(beats(pair4, pair3), true)
  assert.equal(beats(pair3, pair4), false)
  assert.equal(beats(pair3, single), false)
  assert.equal(beats(straight5High, straight5), true)
  assert.equal(beats(straight6, straight5), false)
  assert.equal(beats(bomb, straight5), true)
  assert.equal(beats(bomb2, bomb), true)
  assert.equal(beats(rocket, bomb), true)
  assert.equal(beats(bomb, rocket), false)
})

test('generated plays are valid, unique, and playable', () => {
  const hand = sortCards(
    makeCards([
      [3], [3, 1], [4], [4, 1], [5], [5, 1], [6], [7], [8], [9], [10], [11], [12], [13],
      [14], [15], [16], [17],
    ]),
  )
  const plays = generateAllPlays(hand)
  const keys = plays.map((play) => play.cards.map((card) => card.id).sort().join('|'))
  assert.equal(new Set(keys).size, keys.length)
  for (const play of plays) {
    assert.ok(play.combo)
    assert.ok(play.cards.every((card) => hand.some((held) => held.id === card.id)))
  }
  const options = getPlayableOptions(hand, null)
  assert.ok(options.length > 0)
  assert.ok(options.some((play) => play.combo.type === 'rocket'))
  assert.ok(options.filter((play) => play.combo.type !== 'bomb' && play.combo.type !== 'rocket').length > 0)
})

test('AI bidding returns a legal bid', () => {
  const hand = makeCards([[15], [15, 1], [16], [17], [14], [13], [12], [11], [10], [9], [8], [7], [6], [5], [4], [3], [3, 1]])
  const bid = decideBid(hand, 0)
  assert.ok(bid >= 0 && bid <= 3)
  assert.equal(decideBid(hand, 3), 0)
})

test('AI can finish complete games with legal actions', () => {
  for (let sample = 0; sample < 12; sample += 1) {
    const game = createGame(() => ((sample * 37) % 100) / 100)
    const bid = placeBid(game, 0, 3)
    assert.equal(bid.status, 'landlord')
    assert.equal(game.phase, 'playing')

    let guard = 0
    while (game.phase === 'playing' && guard < 1000) {
      const player = game.current
      const cards = choosePlay(game, player)
      if (cards) {
        const outcome = playCards(game, player, cards)
        assert.equal(outcome.ok, true, outcome.reason)
      } else {
        const outcome = passTurn(game, player)
        assert.equal(outcome.ok, true, `illegal pass by ${player}: ${outcome.reason}`)
      }
      guard += 1
    }
    assert.equal(game.phase, 'finished', `game ${sample} did not finish`)
    assert.ok(game.winnerSide === 'landlord' || game.winnerSide === 'farmers')
  }
})

test('doubling stage doubles the multiplier and spring is detected', () => {
  const game = createGame(() => 0.42, { doubling: true })
  assert.equal(placeBid(game, 0, 3).phase, 'doubling')
  assert.equal(game.doubleTurn, 0)
  assert.equal(placeDouble(game, 0, true).status, 'next')
  assert.equal(placeDouble(game, 1, false).status, 'next')
  assert.equal(placeDouble(game, 2, true).status, 'playing')
  assert.equal(game.phase, 'playing')
  assert.equal(getMultiplier(game), 4)

  const springGame = createGame(() => 0.17, { doubling: false })
  springGame.phase = 'playing'
  springGame.landlord = 0
  springGame.current = 0
  springGame.hands = [makeCards([[3], [3, 1]]), makeCards([[4], [4, 1]]), makeCards([[5], [5, 1]])]
  const outcome = playCards(springGame, 0, springGame.hands[0])
  assert.equal(outcome.finished, true)
  assert.equal(springGame.spring, 'spring')
  assert.equal(getMultiplier(springGame), 2)
})

test('AI difficulty changes doubling conservatism', () => {
  const strong = makeCards([[17], [16], [15], [15, 1], [14], [14, 1], [13]])
  assert.equal(decideDouble(strong, 'easy'), false)
  assert.equal(decideDouble(strong, 'normal'), true)
  assert.equal(decideDouble(strong, 'hard'), true)
  assert.ok(decideBid(strong, 0, 'easy') <= 1)
})

test('card counter counts visible cards by rank', () => {
  const hand = makeCards([[3], [3, 1]])
  const bottom = makeCards([[3, 2]])
  const played = makeCards([[3, 3], [16]])
  const counts = remainingRankCounts({ hand, bottom, played })
  const byRank = Object.fromEntries(counts.map((item) => [item.rank, item.count]))
  assert.equal(byRank[3], 0)
  assert.equal(byRank[16], 0)
  assert.equal(byRank[17], 1)
  assert.equal(byRank[4], 4)
  assert.equal(byRank[15], 4)
  assert.equal(counts.reduce((total, item) => total + item.count, 0), 49)
})

test('empty card counter starts from a full deck', () => {
  const counts = remainingRankCounts()
  assert.equal(counts.length, 15)
  assert.equal(counts.reduce((total, item) => total + item.count, 0), 54)
  assert.equal(counts[0].rank, 17)
  assert.equal(counts[counts.length - 1].rank, 3)
})
