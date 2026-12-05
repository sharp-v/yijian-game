import test from 'node:test'
import assert from 'node:assert/strict'
import {
  autoFinishSolitaire,
  canAutoFinish,
  canPlaceOnFoundation,
  canStackOnTableau,
  createSolitaireDeck,
  createSolitaireState,
  drawStock,
  moveFoundationToTableau,
  moveTableauToTableau,
  moveToFoundation,
  moveWasteToTableau,
  topCard,
} from '../src/games/solitaire.js'

function card(rank, suit, red, faceUp = true) {
  return { id: `${suit}${rank}`, rank, suit, red, faceUp }
}

function emptyState() {
  return {
    tableau: [[], [], [], [], [], [], []],
    stock: [],
    waste: [],
    foundations: { s: [], h: [], c: [], d: [] },
    moves: 0,
    won: false,
  }
}

test('solitaire deck and deal', () => {
  const deck = createSolitaireDeck()
  assert.equal(deck.length, 52)
  assert.equal(new Set(deck.map((item) => item.id)).size, 52)
  const state = createSolitaireState(() => 0.42)
  assert.equal(state.tableau.length, 7)
  assert.deepEqual(state.tableau.map((pile) => pile.length), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(state.stock.length, 24)
  assert.equal(state.waste.length, 0)
  assert.equal(state.tableau.every((pile) => pile.at(-1).faceUp), true)
  assert.equal(state.tableau.every((pile) => pile.slice(0, -1).every((item) => !item.faceUp)), true)
})

test('tableau stacking requires alternating colors and descending ranks', () => {
  assert.equal(canStackOnTableau(card(6, 'h', true), card(7, 's', false)), true)
  assert.equal(canStackOnTableau(card(6, 'h', true), card(7, 'h', true)), false)
  assert.equal(canStackOnTableau(card(8, 'h', true), card(7, 's', false)), false)
  assert.equal(canStackOnTableau(card(13, 's', false), null), true)
})

test('stock draw and waste recycle', () => {
  const state = emptyState()
  state.stock = [card(1, 's', false, false), card(2, 'h', true, false), card(3, 'c', false, false)]
  const drawn = drawStock(state)
  assert.equal(drawn.ok, true)
  assert.equal(drawn.state.waste.length, 3)
  assert.equal(drawn.state.stock.length, 0)
  assert.equal(drawn.state.waste.every((item) => item.faceUp), true)
  const recycled = drawStock(drawn.state)
  assert.equal(recycled.ok, true)
  assert.equal(recycled.state.stock.length, 3)
  assert.equal(recycled.state.waste.length, 0)
})

test('tableau sequence move, foundation move and win state', () => {
  const state = emptyState()
  state.tableau[0] = [card(7, 's', false), card(6, 'h', true), card(5, 'c', false)]
  state.tableau[1] = [card(7, 's', false)]
  const moved = moveTableauToTableau(state, 0, 1, 1)
  assert.equal(moved.ok, true)
  assert.equal(moved.state.tableau[0].length, 1)
  assert.equal(moved.state.tableau[1].length, 3)

  const foundations = emptyState()
  foundations.tableau[0] = [card(1, 'h', true)]
  const collected = moveToFoundation(foundations, { type: 'tableau', col: 0, suit: 'h' })
  assert.equal(collected.ok, true)
  assert.equal(topCard(collected.state.foundations.h).rank, 1)
  assert.equal(canPlaceOnFoundation(card(2, 'h', true), [card(1, 'h', true)]), true)
  assert.equal(canPlaceOnFoundation(card(2, 's', false), [card(1, 'h', true)]), false)

  const back = moveFoundationToTableau(collected.state, 'h', 1)
  assert.equal(back.ok, false)
  collected.state.tableau[1] = [card(2, 's', false)]
  const backToTableau = moveFoundationToTableau(collected.state, 'h', 1)
  assert.equal(backToTableau.ok, true)
})

test('waste to tableau move', () => {
  const state = emptyState()
  state.waste = [card(6, 'h', true)]
  state.tableau[0] = [card(7, 's', false)]
  const moved = moveWasteToTableau(state, 0)
  assert.equal(moved.ok, true)
  assert.equal(moved.state.waste.length, 0)
  assert.equal(topCard(moved.state.tableau[0]).rank, 6)
})

test('auto finish only starts when every remaining card is face up', () => {
  const state = emptyState()
  state.tableau[0] = [card(1, 's', false, true)]
  assert.equal(canAutoFinish(state), true)
  state.stock = [card(5, 's', false, false)]
  assert.equal(canAutoFinish(state), false)
  state.stock = []
  state.tableau[0] = [card(1, 's', false, false)]
  assert.equal(canAutoFinish(state), false)
})

test('auto finish collects tableau tops and completes the game', () => {
  const state = emptyState()
  for (const [suit, red] of [['s', false], ['h', true], ['c', false], ['d', true]]) {
    state.foundations[suit] = Array.from({ length: 12 }, (_, index) => card(index + 1, suit, red))
  }
  state.tableau[0] = [card(13, 's', false)]
  state.tableau[1] = [card(13, 'h', true)]
  state.tableau[2] = [card(13, 'c', false)]
  state.tableau[3] = [card(13, 'd', true)]
  const result = autoFinishSolitaire(state)
  assert.equal(result.ok, true)
  assert.equal(result.moved, 4)
  assert.equal(result.state.won, true)
  assert.equal(Object.values(result.state.foundations).every((pile) => pile.length === 13), true)
})
