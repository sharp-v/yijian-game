export const SUITS = [
  { id: 0, symbol: '♠', name: 'spade', red: false },
  { id: 1, symbol: '♥', name: 'heart', red: true },
  { id: 2, symbol: '♣', name: 'club', red: false },
  { id: 3, symbol: '♦', name: 'diamond', red: true },
]

export const RANK_LABELS = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
  15: '2',
  16: '小王',
  17: '大王',
}

export const COMBO_LABELS = {
  single: '单张',
  pair: '对子',
  triple: '三张',
  triple_single: '三带一',
  triple_pair: '三带二',
  straight: '顺子',
  double_straight: '连对',
  airplane: '飞机',
  airplane_single: '飞机带单',
  airplane_pair: '飞机带对',
  four_two_single: '四带二',
  four_two_pair: '四带两对',
  bomb: '炸弹',
  rocket: '王炸',
}

export function createDeck() {
  const deck = []
  for (let rank = 3; rank <= 15; rank += 1) {
    for (const suit of SUITS) {
      deck.push({
        id: `${rank}-${suit.id}`,
        rank,
        suit: suit.id,
        symbol: suit.symbol,
        red: suit.red,
        joker: false,
      })
    }
  }
  deck.push({ id: 'joker-small', rank: 16, suit: null, symbol: '☆', red: false, joker: true })
  deck.push({ id: 'joker-big', rank: 17, suit: null, symbol: '★', red: true, joker: true })
  return deck
}

export function shuffle(cards, rng = Math.random) {
  const result = [...cards]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function sortCards(cards) {
  return [...cards].sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank
    return (b.suit ?? 0) - (a.suit ?? 0)
  })
}

export function deal(rng = Math.random) {
  const deck = shuffle(createDeck(), rng)
  return {
    hands: [sortCards(deck.slice(0, 17)), sortCards(deck.slice(17, 34)), sortCards(deck.slice(34, 51))],
    bottom: sortCards(deck.slice(51, 54)),
  }
}

export function cardLabel(card) {
  if (card.joker) return RANK_LABELS[card.rank]
  return `${RANK_LABELS[card.rank]}${card.symbol}`
}

export function countRanks(cards) {
  const counts = {}
  for (const card of cards) counts[card.rank] = (counts[card.rank] ?? 0) + 1
  return counts
}

/**
 * Remaining unseen cards for the Dou Dizhu card counter.
 * Visible cards are the player's hand, the revealed bottom cards and all plays.
 */
export function remainingRankCounts({ hand = [], bottom = [], played = [] } = {}) {
  const visible = countRanks([...hand, ...bottom, ...played])
  const totals = {}
  for (let rank = 3; rank <= 15; rank += 1) totals[rank] = 4
  totals[16] = 1
  totals[17] = 1
  return Object.keys(totals)
    .map(Number)
    .sort((a, b) => b - a)
    .map((rank) => ({
      rank,
      label: RANK_LABELS[rank],
      count: Math.max(0, totals[rank] - (visible[rank] ?? 0)),
    }))
}

function isConsecutive(ranks) {
  if (ranks.length < 2) return false
  for (let i = 1; i < ranks.length; i += 1) {
    if (ranks[i] !== ranks[i - 1] + 1) return false
  }
  return true
}

function combo(type, mainRank, length, cards) {
  return {
    type,
    mainRank,
    length,
    cardCount: cards.length,
    cards,
    label: COMBO_LABELS[type] ?? type,
  }
}

/**
 * Identify a legal Dou Dizhu combination. Returns null for anything that is
 * not a recognized play.
 */
export function classify(cards) {
  if (!Array.isArray(cards) || !cards.length) return null
  const n = cards.length
  const counts = countRanks(cards)
  const ranks = Object.keys(counts)
    .map(Number)
    .sort((a, b) => a - b)
  const values = ranks.map((rank) => counts[rank])
  const maxRank = ranks[ranks.length - 1]

  if (n === 2 && ranks.length === 2 && ranks[0] === 16 && ranks[1] === 17) {
    return combo('rocket', 17, 1, cards)
  }
  if (n === 4 && ranks.length === 1) return combo('bomb', ranks[0], 1, cards)
  if (n === 1) return combo('single', ranks[0], 1, cards)
  if (n === 2 && ranks.length === 1) return combo('pair', ranks[0], 1, cards)
  if (n === 3 && ranks.length === 1) return combo('triple', ranks[0], 1, cards)
  if (n === 4 && values.includes(3) && values.includes(1)) {
    const tripleRank = ranks.find((rank) => counts[rank] === 3)
    return combo('triple_single', tripleRank, 1, cards)
  }
  if (n === 5 && values.includes(3) && values.includes(2)) {
    const tripleRank = ranks.find((rank) => counts[rank] === 3)
    return combo('triple_pair', tripleRank, 1, cards)
  }

  if (n >= 5 && ranks.length === n && maxRank <= 14 && isConsecutive(ranks)) {
    return combo('straight', maxRank, ranks.length, cards)
  }
  if (n >= 6 && n % 2 === 0 && ranks.length === n / 2 && maxRank <= 14 && values.every((v) => v === 2) && isConsecutive(ranks)) {
    return combo('double_straight', maxRank, ranks.length, cards)
  }
  if (n >= 6 && n % 3 === 0 && maxRank <= 14 && values.every((v) => v === 3) && isConsecutive(ranks)) {
    return combo('airplane', maxRank, ranks.length, cards)
  }

  const tripleRanks = ranks.filter((rank) => counts[rank] === 3 && rank <= 14)
  if (tripleRanks.length >= 2 && isConsecutive(tripleRanks)) {
    const bodyCount = tripleRanks.length * 3
    const rest = ranks.filter((rank) => !tripleRanks.includes(rank))
    const restCounts = rest.map((rank) => counts[rank])
    const restTotal = n - bodyCount
    if (restTotal === tripleRanks.length && restCounts.every((value) => value <= 2)) {
      return combo('airplane_single', tripleRanks[tripleRanks.length - 1], tripleRanks.length, cards)
    }
    if (restTotal === tripleRanks.length * 2 && restCounts.every((value) => value === 2)) {
      return combo('airplane_pair', tripleRanks[tripleRanks.length - 1], tripleRanks.length, cards)
    }
  }

  const bombRanks = ranks.filter((rank) => counts[rank] === 4)
  if (n === 6 && bombRanks.length === 1) {
    return combo('four_two_single', bombRanks[0], 1, cards)
  }
  if (n === 8 && bombRanks.length === 1) {
    const rest = ranks.filter((rank) => rank !== bombRanks[0])
    if (rest.length === 2 && rest.every((rank) => counts[rank] === 2)) {
      return combo('four_two_pair', bombRanks[0], 1, cards)
    }
  }

  return null
}

export function beats(candidate, previous) {
  if (!candidate) return false
  if (!previous) return true
  if (candidate.type === 'rocket') return previous.type !== 'rocket'
  if (candidate.type === 'bomb') {
    if (previous.type === 'rocket') return false
    if (previous.type === 'bomb') return candidate.mainRank > previous.mainRank
    return true
  }
  if (previous.type === 'bomb' || previous.type === 'rocket') return false
  return (
    candidate.type === previous.type &&
    candidate.cardCount === previous.cardCount &&
    candidate.mainRank > previous.mainRank
  )
}

export function describeCombo(combo) {
  if (!combo) return ''
  if (['straight', 'double_straight', 'airplane'].includes(combo.type)) {
    return `${combo.label} · ${combo.cardCount}张`
  }
  if (combo.type === 'airplane_single' || combo.type === 'airplane_pair') {
    return `${combo.label} · ${combo.cardCount}张`
  }
  return combo.label
}

function addPlay(plays, seen, cards) {
  const sorted = sortCards(cards)
  const key = sorted.map((card) => card.id).sort().join('|')
  if (seen.has(key)) return
  const identified = classify(sorted)
  if (!identified) return
  seen.add(key)
  plays.push({ cards: sorted, combo: identified })
}

function removeCards(hand, cards) {
  const ids = new Set(cards.map((card) => card.id))
  return hand.filter((card) => !ids.has(card.id))
}

function groupByRank(hand) {
  const groups = new Map()
  for (const card of [...hand].sort((a, b) => a.rank - b.rank)) {
    if (!groups.has(card.rank)) groups.set(card.rank, [])
    groups.get(card.rank).push(card)
  }
  return groups
}

/** Enumerate a practical set of legal plays from a hand. */
export function generateAllPlays(hand) {
  const plays = []
  const seen = new Set()
  const groups = groupByRank(hand)
  const ranks = [...groups.keys()].sort((a, b) => a - b)
  const counts = countRanks(hand)

  for (const rank of ranks) {
    const group = groups.get(rank)
    addPlay(plays, seen, [group[0]])
    if (group.length >= 2) addPlay(plays, seen, group.slice(0, 2))
    if (group.length >= 3) addPlay(plays, seen, group.slice(0, 3))
    if (group.length === 4) addPlay(plays, seen, [...group])
  }

  if (groups.has(16) && groups.has(17)) {
    addPlay(plays, seen, [groups.get(16)[0], groups.get(17)[0]])
  }

  const triples = ranks.filter((rank) => counts[rank] >= 3)
  for (const tripleRank of triples) {
    const triple = groups.get(tripleRank).slice(0, 3)
    for (const kickerRank of ranks) {
      if (kickerRank === tripleRank) continue
      addPlay(plays, seen, [...triple, groups.get(kickerRank)[0]])
      if (groups.get(kickerRank).length >= 2) {
        addPlay(plays, seen, [...triple, ...groups.get(kickerRank).slice(0, 2)])
      }
    }
  }

  const uniqueRanks = ranks.filter((rank) => rank <= 14)
  for (let start = 0; start < uniqueRanks.length; start += 1) {
    for (let end = start + 4; end < uniqueRanks.length; end += 1) {
      const window = uniqueRanks.slice(start, end + 1)
      if (!isConsecutive(window)) break
      addPlay(plays, seen, window.map((rank) => groups.get(rank)[0]))
    }
  }

  const pairRanks = ranks.filter((rank) => rank <= 14 && counts[rank] >= 2)
  for (let start = 0; start < pairRanks.length; start += 1) {
    for (let end = start + 2; end < pairRanks.length; end += 1) {
      const window = pairRanks.slice(start, end + 1)
      if (!isConsecutive(window)) break
      addPlay(plays, seen, window.flatMap((rank) => groups.get(rank).slice(0, 2)))
    }
  }

  const tripleOnly = ranks.filter((rank) => rank <= 14 && counts[rank] >= 3)
  for (let start = 0; start < tripleOnly.length; start += 1) {
    for (let end = start + 1; end < tripleOnly.length; end += 1) {
      const window = tripleOnly.slice(start, end + 1)
      if (!isConsecutive(window)) break
      const body = window.flatMap((rank) => groups.get(rank).slice(0, 3))
      addPlay(plays, seen, body)

      const remaining = removeCards(hand, body)
      const wingPool = remaining.filter((card) => !window.includes(card.rank))
      const wingCount = window.length
      if (wingPool.length >= wingCount) {
        addPlay(plays, seen, [...body, ...sortCards(wingPool).slice(-wingCount)])
      }

      const pairPool = [...new Set(wingPool.map((card) => card.rank))].filter(
        (rank) => countRanks(wingPool)[rank] >= 2,
      )
      if (pairPool.length >= wingCount) {
        const wings = pairPool.slice(0, wingCount).flatMap((rank) => {
          const cards = wingPool.filter((card) => card.rank === rank)
          return cards.slice(0, 2)
        })
        addPlay(plays, seen, [...body, ...wings])
      }
    }
  }

  for (const bombRank of ranks.filter((rank) => counts[rank] === 4)) {
    const bomb = groups.get(bombRank)
    const remaining = removeCards(hand, bomb)
    const singles = sortCards(remaining).slice(0, 2)
    if (singles.length === 2) addPlay(plays, seen, [...bomb, ...singles])

    const pairRanks = [...new Set(remaining.map((card) => card.rank))].filter(
      (rank) => countRanks(remaining)[rank] >= 2,
    )
    if (pairRanks.length >= 2) {
      const pairs = pairRanks.slice(0, 2).flatMap((rank) => {
        const cards = remaining.filter((card) => card.rank === rank)
        return cards.slice(0, 2)
      })
      addPlay(plays, seen, [...bomb, ...pairs])
    }
  }

  return plays
}

export function getPlayableOptions(hand, previousCombo = null) {
  return generateAllPlays(hand)
    .filter((play) => beats(play.combo, previousCombo))
    .sort((a, b) => {
      const bombA = a.combo.type === 'bomb' || a.combo.type === 'rocket' ? 1 : 0
      const bombB = b.combo.type === 'bomb' || b.combo.type === 'rocket' ? 1 : 0
      if (bombA !== bombB) return bombA - bombB
      if (a.combo.mainRank !== b.combo.mainRank) return a.combo.mainRank - b.combo.mainRank
      return a.cards.length - b.cards.length
    })
}

export function createGame(rng = Math.random, { doubling = false } = {}) {
  const { hands, bottom } = deal(rng)
  return {
    hands,
    bottom,
    landlord: null,
    phase: 'bidding',
    bids: [null, null, null],
    highestBid: 0,
    highestPlayer: null,
    bidTurn: 0,
    bidCount: 0,
    current: 0,
    lastPlay: null,
    passCount: 0,
    winner: null,
    winnerSide: null,
    baseScore: 0,
    bombs: 0,
    doubling,
    doubled: [false, false, false],
    doubleTurn: null,
    doubleCount: 0,
    playCounts: [0, 0, 0],
    spring: null,
    history: [],
    turnCount: 0,
  }
}

export function getMultiplier(game) {
  const doubles = game.doubled?.filter(Boolean).length ?? 0
  const spring = game.spring ? 1 : 0
  return 2 ** ((game.bombs ?? 0) + doubles + spring)
}

export function nextPlayer(player) {
  return (player + 1) % 3
}

export function placeBid(game, player, value) {
  if (game.phase !== 'bidding') return { ok: false, reason: '当前不是叫分阶段' }
  if (game.bidTurn !== player) return { ok: false, reason: '还没轮到你叫分' }
  if (value !== 0 && (value < 1 || value > 3 || value <= game.highestBid)) {
    return { ok: false, reason: '叫分必须高于当前最高分' }
  }

  game.bids[player] = value
  if (value > game.highestBid) {
    game.highestBid = value
    game.highestPlayer = player
  }
  game.bidCount += 1

  const finished = value === 3 || game.bidCount >= 3
  if (!finished) {
    game.bidTurn = nextPlayer(player)
    return { ok: true, status: 'next' }
  }

  if (game.highestBid === 0) return { ok: true, status: 'all-pass' }

  game.landlord = game.highestPlayer
  game.hands[game.landlord] = sortCards([...game.hands[game.landlord], ...game.bottom])
  game.baseScore = game.highestBid
  game.lastPlay = null
  game.passCount = 0
  game.history.push({ type: 'landlord', player: game.landlord, bid: game.highestBid })
  if (game.doubling) {
    game.phase = 'doubling'
    game.doubleTurn = game.landlord
    game.doubleCount = 0
    return { ok: true, status: 'landlord', phase: 'doubling' }
  }
  game.phase = 'playing'
  game.current = game.landlord
  return { ok: true, status: 'landlord', phase: 'playing' }
}

export function placeDouble(game, player, double) {
  if (game.phase !== 'doubling') return { ok: false, reason: '当前不是加倍阶段' }
  if (game.doubleTurn !== player) return { ok: false, reason: '还没轮到你加倍' }
  game.doubled[player] = Boolean(double)
  game.doubleCount += 1
  game.history.push({ type: 'double', player, value: Boolean(double) })
  if (game.doubleCount >= 3) {
    game.phase = 'playing'
    game.current = game.landlord
    game.lastPlay = null
    game.passCount = 0
    game.doubleTurn = null
    return { ok: true, status: 'playing' }
  }
  game.doubleTurn = nextPlayer(player)
  return { ok: true, status: 'next' }
}

export function validatePlay(game, player, cards) {
  if (game.phase !== 'playing') return { ok: false, reason: '对局尚未开始' }
  if (game.current !== player) return { ok: false, reason: '还没轮到你出牌' }
  if (!cards?.length) return { ok: false, reason: '请先选择要出的牌' }
  const handIds = new Set(game.hands[player].map((card) => card.id))
  if (!cards.every((card) => handIds.has(card.id))) return { ok: false, reason: '牌不在手中' }
  const combo = classify(cards)
  if (!combo) return { ok: false, reason: '这组牌不符合任何牌型' }
  if (game.lastPlay && !beats(combo, game.lastPlay.combo)) {
    return { ok: false, reason: `需要压过${game.lastPlay.combo.label}` }
  }
  return { ok: true, combo }
}

export function playCards(game, player, cards) {
  const result = validatePlay(game, player, cards)
  if (!result.ok) return result

  const ids = new Set(cards.map((card) => card.id))
  game.hands[player] = game.hands[player].filter((card) => !ids.has(card.id))
  game.playCounts[player] = (game.playCounts[player] ?? 0) + 1
  const combo = result.combo
  game.lastPlay = { player, cards: sortCards(cards), combo }
  game.passCount = 0
  game.turnCount += 1
  if (combo.type === 'bomb' || combo.type === 'rocket') game.bombs += 1
  game.history.push({ type: 'play', player, cards: sortCards(cards), combo })
  if (game.history.length > 60) game.history.splice(0, 20)

  if (game.hands[player].length === 0) {
    game.phase = 'finished'
    game.winner = player
    const landlordWon = player === game.landlord
    game.winnerSide = landlordWon ? 'landlord' : 'farmers'
    const farmers = [0, 1, 2].filter((index) => index !== game.landlord)
    if (landlordWon && farmers.every((index) => game.playCounts[index] === 0)) {
      game.spring = 'spring'
    } else if (!landlordWon && game.playCounts[game.landlord] <= 1) {
      game.spring = 'anti-spring'
    }
    game.history.push({ type: 'finish', player, side: game.winnerSide, spring: game.spring })
    return { ok: true, combo, finished: true }
  }

  game.current = nextPlayer(player)
  return { ok: true, combo, finished: false }
}

export function passTurn(game, player) {
  if (game.phase !== 'playing') return { ok: false, reason: '对局尚未开始' }
  if (game.current !== player) return { ok: false, reason: '还没轮到你' }
  if (!game.lastPlay) return { ok: false, reason: '你是本轮先手，必须出牌' }
  if (game.lastPlay.player === player) return { ok: false, reason: '你是本轮先手，必须出牌' }

  game.passCount += 1
  game.turnCount += 1
  game.history.push({ type: 'pass', player })
  if (game.history.length > 60) game.history.splice(0, 20)
  game.current = nextPlayer(player)

  if (game.passCount >= 2) {
    game.lastPlay = null
    game.passCount = 0
  }
  return { ok: true }
}

export function isTeammate(a, b, landlord) {
  return a !== landlord && b !== landlord
}

export function evaluateHandStrength(hand) {
  const counts = countRanks(hand)
  const ranks = Object.keys(counts).map(Number)
  let score = 0
  if (counts[16]) score += 4
  if (counts[17]) score += 5
  if (counts[16] && counts[17]) score += 4
  for (const rank of ranks) {
    if (rank >= 15) score += counts[rank] * 2
    if (rank === 14) score += counts[rank]
    if (counts[rank] === 4) score += 5
    if (counts[rank] === 3) score += 1
  }
  const unique = ranks.filter((rank) => rank <= 14)
  let consecutive = 1
  let best = 1
  for (let i = 1; i < unique.length; i += 1) {
    if (unique[i] === unique[i - 1] + 1) consecutive += 1
    else consecutive = 1
    best = Math.max(best, consecutive)
  }
  if (best >= 5) score += 2
  return score
}

export function decideBid(hand, highestBid = 0, difficulty = 'normal') {
  const strength = evaluateHandStrength(hand)
  let desired = 0
  if (strength >= 13) desired = 3
  else if (strength >= 8) desired = 2
  else if (strength >= 4) desired = 1
  if (difficulty === 'easy') desired = Math.min(desired, 1)
  if (difficulty !== 'hard' && desired > 1 && Math.random() < 0.18) desired -= 1
  return desired > highestBid ? desired : 0
}

export function decideDouble(hand, difficulty = 'normal') {
  const strength = evaluateHandStrength(hand)
  if (difficulty === 'easy') return false
  if (difficulty === 'hard') return strength >= 8
  return strength >= 11
}

export const AI_LEVELS = [
  { id: 'easy', label: '入门', desc: '偏保守，偶尔错过压制机会' },
  { id: 'normal', label: '进阶', desc: '会配合队友，按牌型跟牌' },
  { id: 'hard', label: '高手', desc: '更积极抢地主和加倍，优先走完手牌' },
]

function breaksBomb(hand, cards) {
  const before = countRanks(hand)
  const after = countRanks(cards)
  let penalty = 0
  for (const rank of Object.keys(before)) {
    const total = before[rank]
    const used = after[rank] ?? 0
    if (total === 4 && used > 0 && used < 4) penalty += 1
  }
  const jokers = hand.filter((card) => card.joker).length
  const jokersUsed = cards.filter((card) => card.joker).length
  if (jokers === 2 && jokersUsed === 1) penalty += 1
  return penalty
}

function breaksStructure(hand, cards) {
  const before = countRanks(hand)
  const after = countRanks(cards)
  let penalty = 0
  for (const rank of Object.keys(before)) {
    const total = before[rank]
    const used = after[rank] ?? 0
    if (!used || used >= total) continue
    if (total === 2) penalty += 0.8
    else if (total === 3) penalty += 1
    else if (total === 4) penalty += 1.6
  }
  return penalty
}

function chooseLead(game, player, plays) {
  const hand = game.hands[player]
  const next = nextPlayer(player)
  const teammate = isTeammate(player, next, game.landlord) ? next : null
  let best = null
  let bestScore = -Infinity

  for (const play of plays) {
    const remaining = removeCards(hand, play.cards)
    let score = play.cards.length * 9 - play.combo.mainRank * 1.3
    if (!remaining.length) score += 100_000
    if (remaining.length === 1) score += 28
    else if (remaining.length === 2 && remaining[0].rank === remaining[1].rank) score += 16
    if (play.combo.type === 'bomb') score -= 520
    if (play.combo.type === 'rocket') score -= 760
    if (play.combo.type === 'straight' || play.combo.type === 'double_straight' || play.combo.type === 'airplane') {
      score += 24
    }
    score -= breaksBomb(hand, play.cards) * 58
    score -= breaksStructure(hand, play.cards) * 8
    if (play.combo.type === 'single' && play.combo.mainRank >= 15) score -= 80
    if (play.combo.type === 'single' && play.combo.mainRank >= 16) score -= 60
    if (teammate !== null && game.hands[teammate].length === 1 && play.combo.type === 'single' && play.combo.mainRank <= 14) {
      score += 40
    }
    if (game.landlord !== null) {
      const landlordCount = game.hands[game.landlord].length
      if (player !== game.landlord && landlordCount <= 2 && play.combo.type === 'single') score += 12
    }
    if (score > bestScore) {
      bestScore = score
      best = play
    }
  }

  return best
}

function chooseFollow(game, player, options) {
  const hand = game.hands[player]
  const previousPlayer = game.lastPlay.player
  const previousCombo = game.lastPlay.combo
  const teammate = isTeammate(player, previousPlayer, game.landlord)
  const finishing = options.find((play) => play.cards.length === hand.length)

  if (finishing) return finishing
  // Farmers usually let their partner keep the lead; only jump in when it
  // wins the game outright.
  if (teammate) return null

  const nonBombs = options.filter((play) => play.combo.type !== 'bomb' && play.combo.type !== 'rocket')
  const landlordCount = game.hands[game.landlord].length
  const landlordInDanger = previousPlayer === game.landlord && landlordCount <= 2

  if (nonBombs.length) {
    const scored = nonBombs.map((play) => {
      let score = -play.combo.mainRank * 10 - breaksBomb(hand, play.cards) * 30
      score -= breaksStructure(hand, play.cards) * 14
      if (play.combo.mainRank >= 16) score -= 40
      if (play.combo.mainRank >= 15) score -= 20
      if (landlordInDanger && previousPlayer === game.landlord) score += 18
      return { play, score }
    })
    scored.sort((a, b) => b.score - a.score)
    return scored[0].play
  }

  const bombs = options.filter((play) => play.combo.type === 'bomb' || play.combo.type === 'rocket')
  if (!bombs.length) return null
  if (landlordInDanger || previousCombo.type === 'bomb' || previousCombo.type === 'rocket') {
    bombs.sort((a, b) => a.combo.mainRank - b.combo.mainRank)
    return bombs[0]
  }
  return null
}

/**
 * Decide what the AI should do. Returns an array of cards to play, or null
 * to pass. Leading players never return null (unless the game is over).
 */
export function choosePlay(game, player, difficulty = 'normal') {
  if (game.phase !== 'playing' || game.current !== player) return null
  const hand = game.hands[player]
  const previous = game.lastPlay?.combo ?? null
  const plays = generateAllPlays(hand)

  if (difficulty === 'easy') {
    const options = previous ? plays.filter((play) => beats(play.combo, previous)) : plays
    if (!options.length) return null
    const safe = options.filter((play) => play.combo.type !== 'bomb' && play.combo.type !== 'rocket')
    const pool = safe.length ? safe : options
    return pool[Math.floor(Math.random() * pool.length)]?.cards ?? null
  }

  if (!previous) {
    const lead = chooseLead(game, player, plays)
    return lead ? lead.cards : plays[0]?.cards ?? null
  }
  const options = plays.filter((play) => beats(play.combo, previous))
  if (!options.length) return null
  if (difficulty === 'normal' && options.length > 1 && Math.random() < 0.1) {
    return options[Math.floor(Math.random() * options.length)].cards
  }
  const choice = chooseFollow(game, player, options)
  return choice ? choice.cards : null
}

export function getSeatName(player) {
  return player === 0 ? '你' : player === 1 ? '右家' : '左家'
}

export const AI_NAMES = ['你', '阿岚', '老周']
