const SUITS = [
  { id: 's', symbol: '♠', red: false },
  { id: 'h', symbol: '♥', red: true },
  { id: 'c', symbol: '♣', red: false },
  { id: 'd', symbol: '♦', red: true },
]

export const SUIT_SYMBOLS = Object.fromEntries(SUITS.map((suit) => [suit.id, suit.symbol]))

export function createSolitaireDeck() {
  const deck = []
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank += 1) {
      deck.push({
        id: `${suit.id}${rank}`,
        suit: suit.id,
        rank,
        symbol: suit.symbol,
        red: suit.red,
      })
    }
  }
  return deck
}

function shuffle(cards, rng) {
  const result = [...cards]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function createSolitaireState(rng = Math.random) {
  const deck = shuffle(createSolitaireDeck(), rng)
  const tableau = []
  for (let col = 0; col < 7; col += 1) {
    const pile = []
    for (let row = 0; row <= col; row += 1) {
      const card = deck.pop()
      pile.push({ ...card, faceUp: row === col })
    }
    tableau.push(pile)
  }
  return {
    tableau,
    stock: deck.map((card) => ({ ...card, faceUp: false })),
    waste: [],
    foundations: { s: [], h: [], c: [], d: [] },
    moves: 0,
    won: false,
  }
}

export function topCard(pile) {
  return pile.length ? pile[pile.length - 1] : null
}

export function isRed(card) {
  return Boolean(card?.red)
}

export function canStackOnTableau(card, target) {
  if (!card) return false
  if (!target) return card.rank === 13
  return target.faceUp && target.rank === card.rank + 1 && isRed(target) !== isRed(card)
}

export function canPlaceOnFoundation(card, foundation) {
  if (!card) return false
  const top = topCard(foundation)
  if (!top) return card.rank === 1
  return card.suit === top.suit && card.rank === top.rank + 1
}

function cloneState(state) {
  return {
    tableau: state.tableau.map((pile) => pile.map((card) => ({ ...card }))),
    stock: state.stock.map((card) => ({ ...card })),
    waste: state.waste.map((card) => ({ ...card })),
    foundations: Object.fromEntries(
      Object.entries(state.foundations).map(([suit, pile]) => [suit, pile.map((card) => ({ ...card }))]),
    ),
    moves: state.moves,
    won: state.won,
  }
}

function revealTop(pile) {
  const card = topCard(pile)
  if (card && !card.faceUp) card.faceUp = true
}

export function drawStock(state) {
  const next = cloneState(state)
  if (!next.stock.length) {
    if (!next.waste.length) return { ok: false, state, reason: '牌堆已空' }
    next.stock = next.waste.reverse().map((card) => ({ ...card, faceUp: false }))
    next.waste = []
    next.moves += 1
    return { ok: true, state: next }
  }
  let count = 0
  while (next.stock.length && count < 3) {
    const card = next.stock.pop()
    next.waste.push({ ...card, faceUp: true })
    count += 1
  }
  next.moves += 1
  return { ok: true, state: next }
}

export function moveTableauToTableau(state, fromCol, startIndex, toCol) {
  if (fromCol === toCol) return { ok: false, state, reason: '同一列' }
  const fromPile = state.tableau[fromCol]
  const toPile = state.tableau[toCol]
  if (!fromPile || !toPile) return { ok: false, state, reason: '位置不正确' }
  const card = fromPile[startIndex]
  if (!card?.faceUp) return { ok: false, state, reason: '只能移动翻开的牌' }
  for (let index = startIndex; index < fromPile.length - 1; index += 1) {
    if (!canStackOnTableau(fromPile[index + 1], fromPile[index])) {
      return { ok: false, state, reason: '这组牌不是连续的红黑交替序列' }
    }
  }
  if (!canStackOnTableau(card, topCard(toPile))) {
    return { ok: false, state, reason: '需要红黑交替且点数递减' }
  }
  const next = cloneState(state)
  const moving = next.tableau[fromCol].splice(startIndex)
  next.tableau[toCol].push(...moving)
  revealTop(next.tableau[fromCol])
  next.moves += 1
  return { ok: true, state: next }
}

export function moveWasteToTableau(state, toCol) {
  const card = topCard(state.waste)
  if (!card) return { ok: false, state, reason: '回收堆没有牌' }
  if (!canStackOnTableau(card, topCard(state.tableau[toCol]))) {
    return { ok: false, state, reason: '不能放到这一列' }
  }
  const next = cloneState(state)
  next.waste.pop()
  next.tableau[toCol].push({ ...card, faceUp: true })
  next.moves += 1
  return { ok: true, state: next }
}

export function moveToFoundation(state, source) {
  const next = cloneState(state)
  let card = null
  let reveal = null
  if (source.type === 'waste') {
    card = topCard(next.waste)
    if (!card) return { ok: false, state, reason: '回收堆没有牌' }
    if (!canPlaceOnFoundation(card, next.foundations[source.suit])) {
      return { ok: false, state, reason: '基础堆只能按同花色 A 开始递增' }
    }
    next.waste.pop()
  } else if (source.type === 'tableau') {
    const pile = next.tableau[source.col]
    card = topCard(pile)
    if (!card?.faceUp) return { ok: false, state, reason: '只能收翻开的牌' }
    if (!canPlaceOnFoundation(card, next.foundations[source.suit])) {
      return { ok: false, state, reason: '基础堆只能按同花色 A 开始递增' }
    }
    pile.pop()
    reveal = source.col
  } else {
    return { ok: false, state, reason: '未知来源' }
  }
  next.foundations[source.suit].push({ ...card, faceUp: true })
  if (reveal !== null) revealTop(next.tableau[reveal])
  next.moves += 1
  next.won = Object.values(next.foundations).every((pile) => pile.length === 13)
  return { ok: true, state: next }
}

export function moveFoundationToTableau(state, suit, toCol) {
  const card = topCard(state.foundations[suit])
  if (!card) return { ok: false, state, reason: '基础堆没有牌' }
  if (!canStackOnTableau(card, topCard(state.tableau[toCol]))) {
    return { ok: false, state, reason: '不能放到这一列' }
  }
  const next = cloneState(state)
  next.foundations[suit].pop()
  next.tableau[toCol].push({ ...card, faceUp: true })
  next.moves += 1
  next.won = false
  return { ok: true, state: next }
}

export function autoCollectFoundation(state, source) {
  return moveToFoundation(state, source)
}

export function canAutoFinish(state) {
  if (!state || state.won) return false
  if (state.stock.length || state.waste.length) return false
  return state.tableau.every((pile) => pile.every((card) => card.faceUp))
}

/**
 * Collect every available tableau top card into its foundation.
 * Only safe after every remaining card is face up and the stock/waste are empty.
 */
export function autoFinishSolitaire(state) {
  if (!canAutoFinish(state)) return { ok: false, state, moved: 0 }
  let next = cloneState(state)
  let moved = 0
  let guard = 0
  while (!next.won && guard < 60) {
    let source = null
    for (let col = 0; col < next.tableau.length; col += 1) {
      const card = topCard(next.tableau[col])
      if (card?.faceUp && canPlaceOnFoundation(card, next.foundations[card.suit])) {
        source = { type: 'tableau', col, suit: card.suit }
        break
      }
    }
    if (!source) break
    const result = moveToFoundation(next, source)
    if (!result.ok) break
    next = result.state
    moved += 1
    guard += 1
  }
  return { ok: moved > 0 || next.won, state: next, moved }
}
