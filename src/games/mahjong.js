const SUIT_ORDER = ['m', 'p', 's', 'z']
const SUIT_LABELS = { m: '万', p: '筒', s: '条', z: '字' }
const HONOR_LABELS = ['东', '南', '西', '北', '中', '发', '白']

export const MAHJONG_PLAYER_COUNT = 4

export function tileLabel(tile) {
  if (!tile) return ''
  if (tile.suit === 'z') return HONOR_LABELS[tile.rank - 1] ?? '字'
  return `${tile.rank}${SUIT_LABELS[tile.suit] ?? ''}`
}

export function tileShortLabel(tile) {
  if (!tile) return ''
  if (tile.suit === 'z') return HONOR_LABELS[tile.rank - 1] ?? '字'
  return `${tile.rank}${tile.suit.toUpperCase()}`
}

export function sortTiles(tiles) {
  return [...tiles].sort((a, b) => {
    const suit = SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit)
    if (suit !== 0) return suit
    return a.rank - b.rank || String(a.id).localeCompare(String(b.id))
  })
}

export function createTileSet() {
  const tiles = []
  for (const suit of ['m', 'p', 's']) {
    for (let rank = 1; rank <= 9; rank += 1) {
      for (let copy = 0; copy < 4; copy += 1) {
        tiles.push({ id: `${suit}${rank}-${copy}`, suit, rank })
      }
    }
  }
  for (let rank = 1; rank <= 7; rank += 1) {
    for (let copy = 0; copy < 4; copy += 1) {
      tiles.push({ id: `z${rank}-${copy}`, suit: 'z', rank })
    }
  }
  return tiles
}

function shuffle(tiles, rng) {
  const result = [...tiles]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function countTiles(tiles) {
  const counts = new Map()
  for (const tile of tiles) {
    const key = `${tile.suit}${tile.rank}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

function formMelds(counts, groupsNeeded) {
  if (groupsNeeded === 0) {
    for (const value of counts.values()) if (value !== 0) return false
    return true
  }
  let key = null
  for (const candidate of SUIT_ORDER) {
    for (let rank = 1; rank <= (candidate === 'z' ? 7 : 9); rank += 1) {
      if ((counts.get(`${candidate}${rank}`) ?? 0) > 0) {
        key = `${candidate}${rank}`
        break
      }
    }
    if (key) break
  }
  if (!key) return false

  const suit = key[0]
  const rank = Number(key.slice(1))
  const value = counts.get(key)

  if (value >= 3) {
    counts.set(key, value - 3)
    if (formMelds(counts, groupsNeeded - 1)) {
      counts.set(key, value)
      return true
    }
    counts.set(key, value)
  }

  if (suit !== 'z' && rank <= 7) {
    const keys = [`${suit}${rank}`, `${suit}${rank + 1}`, `${suit}${rank + 2}`]
    if (keys.every((item) => (counts.get(item) ?? 0) > 0)) {
      for (const item of keys) counts.set(item, counts.get(item) - 1)
      if (formMelds(counts, groupsNeeded - 1)) {
        for (const item of keys) counts.set(item, counts.get(item) + 1)
        return true
      }
      for (const item of keys) counts.set(item, counts.get(item) + 1)
    }
  }
  return false
}

export function isWinningHand(tiles, meldCount = 0) {
  if (!Array.isArray(tiles)) return false
  if (meldCount === 0 && tiles.length === 14) {
    const pairs = countTiles(tiles)
    let pairable = true
    for (const value of pairs.values()) {
      if (value % 2 !== 0) {
        pairable = false
        break
      }
    }
    if (pairable) return true
  }
  const expected = 14 - meldCount * 3
  if (tiles.length !== expected) return false
  const counts = countTiles(tiles)
  for (const [key, value] of [...counts.entries()]) {
    if (value >= 2) {
      const suit = key[0]
      const rank = Number(key.slice(1))
      counts.set(key, value - 2)
      const ok = formMelds(counts, 4 - meldCount)
      counts.set(key, value)
      if (ok) return true
    }
  }
  return false
}

function handNeeds(tile, hand) {
  const same = hand.filter((item) => item.suit === tile.suit && item.rank === tile.rank).length
  if (tile.suit === 'z') return same * 3
  let neighbors = 0
  for (const item of hand) {
    if (item.suit !== tile.suit) continue
    const distance = Math.abs(item.rank - tile.rank)
    if (distance === 1) neighbors += 1
    if (distance === 2) neighbors += 0.5
  }
  return same * 3 + neighbors
}

export function aiChooseDiscard(hand) {
  if (!hand.length) return null
  let best = hand[0]
  let bestScore = Number.POSITIVE_INFINITY
  for (const tile of hand) {
    const score = handNeeds(tile, hand) + Math.random() * 0.12
    if (score < bestScore) {
      best = tile
      bestScore = score
    }
  }
  return best
}

export function chiOptions(hand, tile) {
  if (!tile || tile.suit === 'z') return []
  const options = []
  const counts = countTiles(hand)
  const has = (suit, rank) => (counts.get(`${suit}${rank}`) ?? 0) > 0
  const patterns = [
    [tile.rank - 2, tile.rank - 1],
    [tile.rank - 1, tile.rank + 1],
    [tile.rank + 1, tile.rank + 2],
  ]
  for (const pair of patterns) {
    if (pair.some((rank) => rank < 1 || rank > 9)) continue
    if (!pair.every((rank) => has(tile.suit, rank))) continue
    const tiles = []
    for (const rank of pair) {
      const found = hand.find((item) => item.suit === tile.suit && item.rank === rank && !tiles.includes(item))
      if (found) tiles.push(found)
    }
    if (tiles.length === 2) options.push(tiles)
  }
  return options
}

export function createGame(rng = Math.random) {
  const wall = shuffle(createTileSet(), rng)
  const hands = [[], [], [], []]
  for (let round = 0; round < 13; round += 1) {
    for (let player = 0; player < 4; player += 1) {
      hands[player].push(wall.shift())
    }
  }
  hands[0].push(wall.shift())
  for (let player = 0; player < 4; player += 1) hands[player] = sortTiles(hands[player])

  return {
    phase: 'discard',
    turn: 0,
    dealer: 0,
    wall,
    hands,
    melds: [[], [], [], []],
    discards: [],
    lastDiscard: null,
    lastDraw: null,
    claimWindow: null,
    winner: null,
    winType: null,
    winTile: null,
    result: null,
    round: 1,
  }
}

export function getCounts(hand) {
  return countTiles(hand)
}

export function getSelfOptions(game) {
  const player = game.turn
  if (game.phase !== 'discard' || game.winner !== null) return { hu: false, gangs: [] }
  const hand = game.hands[player]
  const meldCount = game.melds[player].length
  const hu = isWinningHand(hand, meldCount)
  const counts = countTiles(hand)
  const gangs = []
  for (const [key, value] of counts.entries()) {
    if (value === 4) {
      const suit = key[0]
      const rank = Number(key.slice(1))
      const tiles = hand.filter((tile) => tile.suit === suit && tile.rank === rank)
      if (tiles.length === 4) gangs.push({ type: 'concealed', tiles, tile: tiles[0] })
    }
  }
  for (const meld of game.melds[player]) {
    if (meld.type !== 'peng') continue
    const tile = meld.tiles[0]
    const extra = hand.find((item) => item.suit === tile.suit && item.rank === tile.rank)
    if (extra) gangs.push({ type: 'added', tiles: [extra], tile: extra, meld })
  }
  return { hu, gangs }
}

export function getClaimOptions(game, player) {
  const window = game.claimWindow
  if (!window) return null
  const entry = window.eligible.find((item) => item.player === player)
  if (!entry) return null
  const responded = window.responses[player]
  return {
    discarder: window.discarder,
    tile: window.tile,
    hu: entry.hu,
    peng: entry.peng,
    gang: entry.gang,
    chi: entry.chi,
    responded: Boolean(responded),
  }
}

export function discardTile(game, player, tileId) {
  if (game.phase !== 'discard' || game.turn !== player || game.winner !== null) {
    return { ok: false, error: '还没轮到你出牌' }
  }
  const index = game.hands[player].findIndex((tile) => tile.id === tileId)
  if (index < 0) return { ok: false, error: '这张牌不在手中' }
  const [tile] = game.hands[player].splice(index, 1)
  game.discards.push({ player, tile })
  game.lastDiscard = { player, tile }
  game.lastDraw = null
  const discarder = player
  const eligible = []
  for (let offset = 1; offset < 4; offset += 1) {
    const candidate = (discarder + offset) % 4
    const hand = game.hands[candidate]
    const same = hand.filter((item) => item.suit === tile.suit && item.rank === tile.rank).length
    const meldCount = game.melds[candidate].length
    const hu = isWinningHand([...hand, tile], meldCount)
    const chi = candidate === (discarder + 1) % 4 ? chiOptions(hand, tile) : []
    if (!hu && same < 2 && !chi.length) continue
    eligible.push({
      player: candidate,
      hu,
      peng: same >= 2,
      gang: same >= 3,
      chi,
      priority: hu ? 4 : same >= 3 ? 3 : same >= 2 ? 2 : 1,
    })
  }
  if (!eligible.length) {
    advanceDraw(game, (discarder + 1) % 4)
    return { ok: true, claimed: false }
  }
  game.phase = 'claim'
  game.claimWindow = {
    discarder,
    tile,
    eligible,
    responses: {},
  }
  return { ok: true, claimed: true, claims: eligible }
}

export function respondClaim(game, player, response) {
  const window = game.claimWindow
  if (game.phase !== 'claim' || !window) return { ok: false, error: '现在不能吃碰杠胡' }
  const entry = window.eligible.find((item) => item.player === player)
  if (!entry) return { ok: false, error: '你不能响应这张牌' }
  if (window.responses[player]) return { ok: false, error: '已经响应过' }
  const type = response?.type
  if (type === 'hu' && !entry.hu) return { ok: false, error: '不能胡这张牌' }
  if (type === 'peng' && !entry.peng) return { ok: false, error: '不能碰' }
  if (type === 'gang' && !entry.gang) return { ok: false, error: '不能杠' }
  if (type === 'chi') {
    if (!entry.chi.length) return { ok: false, error: '不能吃' }
    const ids = new Set((response.tiles ?? []).map((tile) => (typeof tile === 'string' ? tile : tile.id)))
    if (!entry.chi.some((option) => option.length === 2 && option.every((tile) => ids.has(tile.id)))) {
      return { ok: false, error: '吃牌组合不合法' }
    }
  }
  if (!['hu', 'peng', 'gang', 'chi', 'pass'].includes(type)) {
    return { ok: false, error: '未知操作' }
  }
  window.responses[player] = {
    type,
    tiles: Array.isArray(response.tiles)
      ? response.tiles.map((tile) => (typeof tile === 'string' ? tile : tile.id))
      : [],
  }
  return { ok: true, allResponded: window.eligible.every((item) => window.responses[item.player]) }
}

function removeDiscard(game, window) {
  const index = game.discards.findIndex(
    (entry) => entry.player === window.discarder && entry.tile.id === window.tile.id,
  )
  if (index >= 0) game.discards.splice(index, 1)
}

function finishWin(game, player, selfDraw, winTile) {
  const meldCount = game.melds[player].length
  const hand = game.hands[player]
  const sevenPairs = meldCount === 0 && hand.length === 14 && (() => {
    const counts = countTiles(hand)
    return [...counts.values()].every((value) => value % 2 === 0)
  })()
  const gangCount = game.melds[player].filter((meld) => meld.type === 'gang').length
  const fan = 1 + (selfDraw ? 1 : 0) + (sevenPairs ? 2 : 0) + gangCount
  const labels = []
  if (sevenPairs) labels.push('七对')
  if (selfDraw) labels.push('自摸')
  else labels.push('点炮')
  if (gangCount) labels.push(`${gangCount} 杠`)
  game.phase = 'finished'
  game.winner = player
  game.winType = selfDraw ? 'self-draw' : 'discard'
  game.winTile = winTile ?? null
  game.result = {
    winner: player,
    selfDraw: Boolean(selfDraw),
    winTile: winTile ?? null,
    fan,
    score: fan,
    sevenPairs,
    label: labels.join(' · '),
  }
  game.claimWindow = null
}

function advanceDraw(game, player) {
  if (!game.wall.length) {
    game.phase = 'finished'
    game.winner = null
    game.result = { winner: null, draw: true, label: '流局', score: 0 }
    return
  }
  const tile = game.wall.pop()
  game.hands[player].push(tile)
  game.hands[player] = sortTiles(game.hands[player])
  game.turn = player
  game.phase = 'discard'
  game.lastDraw = tile
  game.lastDiscard = null
  game.claimWindow = null
}

export function resolveClaims(game) {
  const window = game.claimWindow
  if (game.phase !== 'claim' || !window) return { ok: false, error: '没有待处理的响应' }
  if (!window.eligible.every((item) => window.responses[item.player])) {
    return { ok: false, error: '还有玩家没有响应' }
  }
  const discarder = window.discarder
  const responses = window.eligible
    .map((item) => ({ ...window.responses[item.player], player: item.player, entry: item }))
    .filter((item) => item.type !== 'pass')
  const priority = { hu: 4, gang: 3, peng: 2, chi: 1 }
  responses.sort((a, b) => {
    const diff = (priority[b.type] ?? 0) - (priority[a.type] ?? 0)
    if (diff !== 0) return diff
    return ((a.player - discarder + 4) % 4) - ((b.player - discarder + 4) % 4)
  })
  const choice = responses[0]
  if (!choice) {
    advanceDraw(game, (discarder + 1) % 4)
    return { ok: true, resolved: 'draw' }
  }
  if (choice.type === 'hu') {
    game.hands[choice.player] = sortTiles([...game.hands[choice.player], window.tile])
    finishWin(game, choice.player, false, window.tile)
    return { ok: true, resolved: 'hu' }
  }

  removeDiscard(game, window)
  const hand = game.hands[choice.player]
  if (choice.type === 'peng') {
    const removed = []
    for (let i = hand.length - 1; i >= 0 && removed.length < 2; i -= 1) {
      if (hand[i].suit === window.tile.suit && hand[i].rank === window.tile.rank) {
        removed.push(...hand.splice(i, 1))
      }
    }
    game.melds[choice.player].push({
      type: 'peng',
      tiles: [window.tile, ...removed],
      from: discarder,
      exposed: true,
    })
  } else if (choice.type === 'gang') {
    const removed = []
    for (let i = hand.length - 1; i >= 0 && removed.length < 3; i -= 1) {
      if (hand[i].suit === window.tile.suit && hand[i].rank === window.tile.rank) {
        removed.push(...hand.splice(i, 1))
      }
    }
    game.melds[choice.player].push({
      type: 'gang',
      tiles: [window.tile, ...removed],
      from: discarder,
      exposed: true,
    })
    if (game.wall.length) {
      const replacement = game.wall.pop()
      hand.push(replacement)
      game.lastDraw = replacement
    } else {
      game.phase = 'finished'
      game.result = { winner: null, draw: true, label: '流局', score: 0 }
      game.claimWindow = null
      return { ok: true, resolved: 'gang', draw: true }
    }
  } else if (choice.type === 'chi') {
    const ids = new Set(choice.tiles)
    const removed = []
    for (let i = hand.length - 1; i >= 0; i -= 1) {
      if (ids.has(hand[i].id)) {
        removed.push(...hand.splice(i, 1))
      }
    }
    game.melds[choice.player].push({
      type: 'chi',
      tiles: [window.tile, ...removed],
      from: discarder,
      exposed: true,
    })
  }
  game.hands[choice.player] = sortTiles(game.hands[choice.player])
  game.phase = 'discard'
  game.turn = choice.player
  game.claimWindow = null
  game.lastDiscard = null
  if (!game.wall.length && game.hands[choice.player].length === 0) {
    // This can only happen if a replacement draw exhausted the wall.
    game.phase = 'finished'
    game.result = { winner: null, draw: true, label: '流局', score: 0 }
  }
  return { ok: true, resolved: choice.type }
}

export function selfHu(game, player) {
  if (game.phase !== 'discard' || game.turn !== player) return { ok: false, error: '还没轮到你' }
  if (!isWinningHand(game.hands[player], game.melds[player].length)) {
    return { ok: false, error: '当前手牌还不能胡' }
  }
  finishWin(game, player, true, game.lastDraw ?? null)
  return { ok: true, result: game.result }
}

export function selfGang(game, player, tileId, type = 'concealed') {
  if (game.phase !== 'discard' || game.turn !== player) return { ok: false, error: '还没轮到你' }
  const hand = game.hands[player]
  const target = hand.find((tile) => tile.id === tileId)
    ?? (tileId?.suit ? hand.find((tile) => tile.suit === tileId.suit && tile.rank === tileId.rank) : null)
  if (!target) return { ok: false, error: '这张牌不在手中' }
  if (type === 'concealed') {
    const same = hand.filter((tile) => tile.suit === target.suit && tile.rank === target.rank)
    if (same.length < 4) return { ok: false, error: '四张相同才能杠' }
    for (const tile of same) hand.splice(hand.indexOf(tile), 1)
    game.melds[player].push({ type: 'gang', tiles: same, exposed: false })
  } else {
    const meld = game.melds[player].find(
      (item) => item.type === 'peng' && item.tiles[0].suit === target.suit && item.tiles[0].rank === target.rank,
    )
    if (!meld) return { ok: false, error: '没有可以补杠的碰' }
    hand.splice(hand.indexOf(target), 1)
    meld.type = 'gang'
    meld.tiles.push(target)
  }
  if (game.wall.length) {
    const replacement = game.wall.pop()
    hand.push(replacement)
    game.hands[player] = sortTiles(hand)
    game.lastDraw = replacement
  } else {
    game.phase = 'finished'
    game.result = { winner: null, draw: true, label: '流局', score: 0 }
    return { ok: true, draw: true }
  }
  return { ok: true }
}

export function getScore(result) {
  return result?.score ?? 0
}
