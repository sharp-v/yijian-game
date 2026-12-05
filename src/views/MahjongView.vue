<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import BaseModal from '../components/BaseModal.vue'
import LanModal from '../components/LanModal.vue'
import { readOnlineInvite } from '../lib/online-invite'
import LandscapeGate from '../components/LandscapeGate.vue'
import MahjongTile from '../components/MahjongTile.vue'
import {
  MAHJONG_VARIANTS,
  aiChooseDiscard,
  createGame,
  discardTile,
  getClaimOptions,
  getSelfOptions,
  getMahjongVariant,
  getWaitingTiles,
  resolveClaims,
  respondClaim,
  selfGang,
  selfHu,
  sortTiles,
  tileLabel,
} from '../games/mahjong'
import { recordPlay, recordResult } from '../lib/stats'
import { useLan } from '../lib/lan'
import { canonicalNames } from '../lib/names'
import { sfx } from '../lib/audio'
import { onlineOptions } from '../lib/online-options'

const props = defineProps({
  game: { type: Object, required: true },
})

const emit = defineEmits(['back'])

const lan = useLan()
const mode = ref('solo')
const lanOpen = ref(false)
const inviteRoom = ref('')
const mobileConfigOpen = ref(false)
const variant = ref('tuiduhu')
const match = ref(createGame(Math.random, variant.value))
const myIndex = ref(0)
const soloDealer = ref(0)
const names = ref(['你', '阿岚', '老周', '小满'])
const selectedId = ref(null)
const notice = ref('')
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)
const roomBroken = ref(false)
const claimSubmitted = ref(false)
const lastClaimKey = ref(null)
const auto = ref(false)
const remoteCounts = ref([0, 0, 0, 0])
const remoteWall = ref(0)
const remoteClaims = ref(null)
const remoteSelf = ref(null)

let peerSlots = {}
let aiTimer = null
let resultTimer = null
let noticeTimer = null
let autoTimer = null
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

function emptyGame(variantId = variant.value) {
  const game = createGame(Math.random, variantId)
  game.hands = [[], [], [], []]
  game.wall = []
  game.melds = [[], [], [], []]
  game.discards = []
  game.claimWindow = null
  game.lastDiscard = null
  game.lastDraw = null
  game.winner = null
  game.result = null
  return game
}

const phase = computed(() => match.value.phase)
const hand = computed(() => match.value.hands[myIndex.value] ?? [])
const counts = computed(() =>
  mode.value === 'solo' || mode.value === 'host'
    ? match.value.hands.map((tiles) => tiles.length)
    : remoteCounts.value,
)
const wallCount = computed(() =>
  mode.value === 'solo' || mode.value === 'host' ? match.value.wall.length : remoteWall.value,
)
const turn = computed(() => match.value.turn)
const variantConfig = computed(() => getMahjongVariant(variant.value))
const missingSuit = computed(() => match.value.missingSuit?.[myIndex.value] ?? null)
const missingSuitLabel = computed(() => ({ m: '万', p: '筒', s: '条', z: '字' }[missingSuit.value] ?? ''))
const mustDiscardMissing = computed(
  () => Boolean(missingSuit.value) && hand.value.some((tile) => tile.suit === missingSuit.value),
)
const topIndex = computed(() => (myIndex.value + 2) % 4)
const rightIndex = computed(() => (myIndex.value + 1) % 4)
const leftIndex = computed(() => (myIndex.value + 3) % 4)
const isMyTurn = computed(
  () => mode.value !== 'spectator' && phase.value === 'discard' && turn.value === myIndex.value && match.value.winner === null,
)
const currentName = computed(() => playerName(turn.value))
const claimKey = computed(() => {
  const window = match.value.claimWindow
  return window ? `${window.discarder}:${window.tile.id}` : null
})
const claimOptions = computed(() => {
  if (mode.value === 'spectator') return null
  if (mode.value === 'guest') return remoteClaims.value
  return getClaimOptions(match.value, myIndex.value)
})
const selfOptions = computed(() => {
  if (mode.value === 'spectator') return null
  if (mode.value === 'guest') return remoteSelf.value
  if (!isMyTurn.value) return null
  return getSelfOptions(match.value)
})
const canClaim = computed(
  () =>
    mode.value !== 'spectator' &&
    phase.value === 'claim' &&
    claimOptions.value &&
    !claimOptions.value.responded &&
    !(mode.value === 'guest' && claimSubmitted.value),
)
const selectedTile = computed(() => hand.value.find((tile) => tile.id === selectedId.value) ?? null)
const lastDiscardId = computed(() => match.value.lastDiscard?.tile?.id ?? null)
const myMelds = computed(() => match.value.melds[myIndex.value] ?? [])
const myFlowers = computed(() => match.value.flowers?.[myIndex.value] ?? [])
const selectedSafety = computed(() => {
  const tile = selectedTile.value
  if (!tile) return ''
  const key = `${tile.suit}${tile.rank}`
  let seen = 0
  const owners = new Set()
  for (const entry of match.value.discards) {
    if (`${entry.tile.suit}${entry.tile.rank}` === key) {
      seen += 1
      owners.add(entry.player)
    }
  }
  for (const meld of Object.values(match.value.melds).flat()) {
    seen += meld.tiles.filter((item) => `${item.suit}${item.rank}` === key).length
  }
  seen += hand.value.filter((item) => `${item.suit}${item.rank}` === key).length
  if (seen >= 4) return '已绝张'
  if (owners.size >= 3) return '三家现物'
  if (owners.size >= 2) return '两家现物'
  if (owners.size === 1) return '一家现物'
  return '生张'
})
const waitingTiles = computed(() => {
  if (match.value.phase === 'finished') return []
  const visible = [
    ...match.value.discards.map((entry) => entry.tile),
    ...myMelds.value.flatMap((meld) => meld.tiles),
  ]
  return getWaitingTiles(hand.value, myMelds.value.length, missingSuit.value, visible)
})
const resultLines = computed(() => {
  if (!result.value.show) return []
  const r = match.value.result
  if (!r) return []
  if (r.winner === null) {
    return [
      { label: '牌墙', value: `${wallCount.value} 张` },
      { label: '结果', value: '流局' },
    ]
  }
  return [
    { label: '和牌', value: playerName(r.winner) },
    { label: '方式', value: r.selfDraw ? '自摸' : '点炮' },
    { label: '番数', value: `${r.fan} 番` },
    { label: '番型', value: r.label },
    { label: '庄家', value: playerName(match.value.dealer) },
    { label: '剩余牌墙', value: `${wallCount.value} 张` },
  ]
})

function playerName(index) {
  return names.value[index] ?? `玩家${index + 1}`
}

function displayName(index) {
  if (mode.value === 'spectator') return playerName(index)
  return index === myIndex.value ? '你' : playerName(index)
}

function avatarOf(index) {
  return ['东', '南', '西', '北'][index] ?? '牌'
}

function discardsFor(index) {
  return match.value.discards.filter((entry) => entry.player === index)
}

function meldLabel(meld) {
  if (meld.type === 'peng') return '碰'
  if (meld.type === 'gang') return '杠'
  if (meld.type === 'chi') return '吃'
  return '牌'
}

function tileText(tiles) {
  return tiles.map((tile) => tileLabel(tile)).join(' ')
}

function clearTimers() {
  if (aiTimer) clearTimeout(aiTimer)
  if (resultTimer) clearTimeout(resultTimer)
  if (noticeTimer) clearTimeout(noticeTimer)
  if (autoTimer) clearTimeout(autoTimer)
  aiTimer = null
  resultTimer = null
  noticeTimer = null
  autoTimer = null
}

function showNotice(message, duration = 1600) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, duration)
}

function resetRoundState() {
  selectedId.value = null
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  claimSubmitted.value = false
  lastClaimKey.value = null
  remoteClaims.value = null
  remoteSelf.value = null
  notice.value = ''
}

function startSolo(rotateDealer = false) {
  clearTimers()
  mode.value = 'solo'
  myIndex.value = 0
  if (rotateDealer) soloDealer.value = (soloDealer.value + 1) % 4
  names.value = ['你', '阿岚', '老周', '小满']
  match.value = createGame(Math.random, variant.value, soloDealer.value)
  resetRoundState()
  recordPlay('mahjong')
  scheduleAI(700)
}

function changeVariant() {
  soloDealer.value = 0
  if (mode.value === 'solo') startSolo()
  mobileConfigOpen.value = false
}

function startHostedMatch() {
  clearTimers()
  resetRoundState()
  match.value = createGame(Math.random, variant.value)
  recordPlay('mahjong')
  broadcastStart(true)
}

function beginHostedGame() {
  if (lan.state.peers.length < 3) return
  variant.value = getMahjongVariant(onlineOptions.mahjongVariant).id
  mode.value = 'host'
  myIndex.value = 0
  names.value = canonicalNames([
    lan.state.selfName || '房主',
    ...lan.state.peers.slice(0, 3).map((peer) => peer.name || '玩家'),
  ])
  peerSlots = {}
  lan.state.peers.slice(0, 3).forEach((peer, index) => {
    peerSlots[peer.peerId] = index + 1
  })
  lanOpen.value = false
  roomBroken.value = false
  startHostedMatch()
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'mahjong')) return
  clearTimers()
  const spectating = Boolean(payload.spectator || lan.state.spectator)
  mode.value = spectating ? 'spectator' : 'guest'
  variant.value = getMahjongVariant(payload.variant ?? payload.state?.variant).id
  myIndex.value = spectating ? 0 : Number(payload.slot) || 1
  names.value = payload.names ?? ['房主', '玩家一', '玩家二', '玩家三']
  lanOpen.value = false
  roomBroken.value = false
  resetRoundState()
  match.value = emptyGame(variant.value)
  if (payload.record && !spectating) recordPlay('mahjong')
  applyState(payload.state)
}

function spectatorStartPayload(record = false) {
  return {
    gameId: 'mahjong',
    slot: 0,
    spectator: true,
    names: names.value,
    variant: variant.value,
    record: false,
    state: snapshotFor(0),
  }
}

function snapshotFor(slot) {
  return {
    variant: match.value.variant,
    missingSuit: [...(match.value.missingSuit ?? [null, null, null, null])],
    phase: match.value.phase,
    turn: match.value.turn,
    dealer: match.value.dealer,
    wallCount: match.value.wall.length,
    hands: match.value.hands.map((tiles) => tiles.length),
    hand: (match.value.hands[slot] ?? []).map((tile) => ({ ...tile })),
    melds: match.value.melds,
    discards: match.value.discards,
    lastDiscard: match.value.lastDiscard,
    lastDraw: match.value.lastDraw,
    winner: match.value.winner,
    winType: match.value.winType,
    winTile: match.value.winTile,
    result: match.value.result,
    claims: match.value.phase === 'claim' ? getClaimOptions(match.value, slot) : null,
    self: match.value.phase === 'discard' && match.value.turn === slot
      ? getSelfOptions(match.value)
      : null,
    claimKey: claimKey.value,
    names: [...names.value],
  }
}

function broadcastState() {
  if (mode.value !== 'host') return
  for (const [peerId, slot] of Object.entries(peerSlots)) {
    lan.send('state', { state: snapshotFor(Number(slot)) }, peerId)
  }
  lan.sendSpectators('state', { state: snapshotFor(0), spectator: true })
}

function broadcastStart(record) {
  for (const [peerId, slot] of Object.entries(peerSlots)) {
    lan.send(
      'start',
      {
        gameId: 'mahjong',
        slot: Number(slot),
        names: names.value,
        variant: variant.value,
        record,
        state: snapshotFor(Number(slot)),
      },
      peerId,
    )
  }
  lan.sendSpectators('start', spectatorStartPayload(record))
}

function applyState(state) {
  if (!state) return
  const target = match.value
  target.variant = getMahjongVariant(state.variant ?? variant.value).id
  variant.value = target.variant
  target.missingSuit = Array.isArray(state.missingSuit)
    ? [...state.missingSuit]
    : [null, null, null, null]
  target.phase = state.phase
  target.turn = state.turn
  target.dealer = state.dealer
  target.wall = []
  target.hands = [[], [], [], []]
  target.hands[myIndex.value] = (state.hand ?? []).map((tile) => ({ ...tile }))
  target.melds = state.melds ?? [[], [], [], []]
  target.discards = state.discards ?? []
  target.lastDiscard = state.lastDiscard ?? null
  target.lastDraw = state.lastDraw ?? null
  target.winner = state.winner ?? null
  target.winType = state.winType ?? null
  target.winTile = state.winTile ?? null
  target.result = state.result ?? null
  remoteCounts.value = state.hands ?? [0, 0, 0, 0]
  remoteWall.value = state.wallCount ?? 0
  remoteClaims.value = state.claims ?? null
  remoteSelf.value = state.self ?? null
  names.value = Array.isArray(state.names) && state.names.length === 4 ? state.names : names.value
  if (state.claimKey !== lastClaimKey.value) {
    lastClaimKey.value = state.claimKey ?? null
    claimSubmitted.value = false
  }
  if (!state.claimKey) claimSubmitted.value = false
  selectedId.value = selectedId.value && hand.value.some((tile) => tile.id === selectedId.value)
    ? selectedId.value
    : null
  checkFinish()
}

function checkFinish() {
  if (match.value.phase !== 'finished' || !match.value.result || resultRecorded.value) return
  resultRecorded.value = true
  clearTimers()
  const r = match.value.result
  const draw = r.winner === null
  const spectating = mode.value === 'spectator'
  const humanWon = !spectating && !draw && r.winner === myIndex.value
  if (!spectating) recordResult('mahjong', draw ? 'draw' : humanWon ? 'win' : 'loss')
  sfx(draw || spectating ? 'tick' : humanWon ? 'win' : 'lose')
  result.value = {
    show: false,
    tone: draw || spectating ? 'draw' : humanWon ? 'win' : 'loss',
    title: draw ? '流局' : spectating ? `${playerName(r.winner)} 和牌` : humanWon ? '你和牌了' : `${playerName(r.winner)} 和牌`,
    subtitle: draw
      ? '牌墙摸完，本局没有人胡牌。'
      : `${r.label} · ${r.selfDraw ? '自摸' : '点炮'} · ${r.fan} 番。${spectating ? '观战结束' : ''}`,
  }
  resultTimer = setTimeout(() => {
    result.value.show = true
  }, 620)
}

function afterEngine() {
  if (match.value.phase === 'finished') checkFinish()
  if (mode.value === 'host') broadcastState()
  if (mode.value === 'solo') {
    if (match.value.phase === 'claim') scheduleAI(420)
    else if (match.value.phase === 'discard' && match.value.turn !== 0) scheduleAI(520)
  }
}

function selectTile(tile) {
  if (!isMyTurn.value) return
  if (mustDiscardMissing.value && tile.suit !== missingSuit.value) {
    showNotice(`请先打完定缺的${missingSuitLabel.value}`, 1400)
    return
  }
  selectedId.value = selectedId.value === tile.id ? null : tile.id
  sfx('flip')
}

function discardSelected() {
  if (!isMyTurn.value || !selectedId.value) return
  if (mode.value === 'guest') {
    lan.send('discard', { tileId: selectedId.value })
    selectedId.value = null
    showNotice('出牌已发送，等待房主确认…', 1200)
    return
  }
  const out = discardTile(match.value, myIndex.value, selectedId.value)
  if (!out.ok) {
    showNotice(out.error)
    sfx('error')
    return
  }
  selectedId.value = null
  sfx('deal')
  afterEngine()
}

function humanSelfHu() {
  if (!selfOptions.value?.hu) return
  if (mode.value === 'guest') {
    lan.send('self-hu', {})
    showNotice('已发送自摸，等待房主确认…', 1200)
    return
  }
  const out = selfHu(match.value, myIndex.value)
  if (!out.ok) {
    showNotice(out.error)
    return
  }
  sfx('win')
  afterEngine()
}

function humanSelfGang(gang) {
  if (mode.value === 'guest') {
    lan.send('self-gang', { tileId: gang.tile.id, type: gang.type })
    showNotice('已发送杠牌，等待房主确认…', 1200)
    return
  }
  const out = selfGang(match.value, myIndex.value, gang.tile.id, gang.type)
  if (!out.ok) {
    showNotice(out.error)
    return
  }
  selectedId.value = null
  sfx('capture')
  afterEngine()
}

function humanClaim(type, tiles = []) {
  if (!canClaim.value) return
  if (mode.value === 'guest') {
    lan.send('claim', { type, tiles: tiles.map((tile) => tile.id) })
    claimSubmitted.value = true
    return
  }
  const out = respondClaim(match.value, myIndex.value, { type, tiles })
  if (!out.ok) {
    showNotice(out.error)
    return
  }
  if (out.allResponded) {
    resolveClaims(match.value)
    sfx(type === 'hu' ? 'win' : 'capture')
    afterEngine()
    return
  }
  sfx('tick')
  afterEngine()
}

function scheduleAI(delay = 600) {
  if (mode.value !== 'solo') return
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = setTimeout(() => {
    aiTimer = null
    if (mode.value !== 'solo') return
    if (match.value.phase === 'claim') {
      runAiClaims()
    } else if (match.value.phase === 'discard' && match.value.turn !== 0) {
      runAiTurn()
    }
  }, delay)
}

function aiIsReady(player) {
  const hand = match.value.hands[player] ?? []
  const meldCount = match.value.melds[player]?.length ?? 0
  const visible = [
    ...match.value.discards.map((entry) => entry.tile),
    ...Object.values(match.value.melds).flat().flatMap((meld) => meld.tiles),
  ]
  return getWaitingTiles(hand, meldCount, match.value.missingSuit?.[player], visible).length > 0
}

function aiClaimDecision(entry) {
  if (entry.hu) return { type: 'hu' }
  // Do not break an already-ready hand just to expose a meld.
  if (aiIsReady(entry.player)) return { type: 'pass' }
  if (entry.gang) return { type: 'gang' }
  if (entry.peng && Math.random() < 0.72) return { type: 'peng' }
  if (entry.chi.length && Math.random() < 0.5) {
    const option = entry.chi[Math.floor(Math.random() * entry.chi.length)]
    return { type: 'chi', tiles: option }
  }
  return { type: 'pass' }
}

function runAiClaims() {
  const window = match.value.claimWindow
  if (!window) return
  for (const entry of window.eligible) {
    if (entry.player === 0 || window.responses[entry.player]) continue
    const decision = aiClaimDecision(entry)
    respondClaim(match.value, entry.player, decision)
  }
  const playerEntry = window.eligible.find((entry) => entry.player === 0)
  if (window.eligible.every((entry) => window.responses[entry.player])) {
    resolveClaims(match.value)
    sfx('tick')
    afterEngine()
    return
  }
  if (!playerEntry) {
    // All eligible players are AI; the loop above should have answered everyone.
    return
  }
  // The human still has a claim window; the UI will resolve it.
}

function runAiTurn() {
  if (mode.value !== 'solo' || match.value.phase !== 'discard') return
  const player = match.value.turn
  if (player === 0) return
  const options = getSelfOptions(match.value)
  if (options.hu) {
    selfHu(match.value, player)
    sfx('win')
    afterEngine()
    return
  }
  if (options.gangs.length && Math.random() < 0.28) {
    const gang = options.gangs[0]
    selfGang(match.value, player, gang.tile.id, gang.type)
    sfx('capture')
    afterEngine()
    return
  }
  const tile = aiChooseDiscard(match.value.hands[player], match.value.missingSuit?.[player])
  if (!tile) return
  const out = discardTile(match.value, player, tile.id)
  if (!out.ok) return
  sfx('deal')
  afterEngine()
}

function toggleAuto() {
  auto.value = !auto.value
  showNotice(auto.value ? '已开启托管，轮到你时自动摸打 / 响应' : '已取消托管', 1300)
  if (auto.value) scheduleAuto(300)
  else if (autoTimer) {
    clearTimeout(autoTimer)
    autoTimer = null
  }
}

function scheduleAuto(delay = 650) {
  if (autoTimer) clearTimeout(autoTimer)
  autoTimer = null
  if (!auto.value || roomBroken.value) return
  if (match.value.phase === 'finished' || match.value.winner !== null) return
  if (match.value.phase === 'claim' && canClaim.value) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || !canClaim.value) return
      autoClaim()
    }, delay)
    return
  }
  if (match.value.phase === 'discard' && isMyTurn.value) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || !isMyTurn.value) return
      autoTurn()
    }, delay)
  }
}

function autoClaim() {
  const options = claimOptions.value
  if (!options) return
  if (options.hu) {
    humanClaim('hu')
    return
  }
  if (options.gang) {
    humanClaim('gang')
    return
  }
  if (options.peng) {
    humanClaim('peng')
    return
  }
  if (options.chi?.length) {
    humanClaim('chi', options.chi[0])
    return
  }
  humanClaim('pass')
}

function autoTurn() {
  if (!isMyTurn.value) return
  if (selfOptions.value?.hu) {
    humanSelfHu()
    return
  }
  const gang = selfOptions.value?.gangs?.[0]
  if (gang) {
    humanSelfGang(gang)
    return
  }
  const tile = aiChooseDiscard(hand.value, missingSuit.value)
  if (!tile) return
  selectedId.value = tile.id
  discardSelected()
}

function hintDiscard() {
  if (!isMyTurn.value) return
  const tile = aiChooseDiscard(hand.value, missingSuit.value)
  if (!tile) return
  selectedId.value = tile.id
  showNotice(`建议打出 ${tileLabel(tile)}`, 1200)
  sfx('flip')
}

watch(
  [
    auto,
    roomBroken,
    () => mode.value,
    () => phase.value,
    () => turn.value,
    () => claimKey.value,
    () => match.value.winner,
  ],
  () => scheduleAuto(),
)

function handleLanMessage({ peerId, event, payload }) {
  if (event === 'start') {
    if (mode.value !== 'host') beginGuestGame(payload)
    return
  }
  if (event === 'state') {
    if (mode.value === 'guest' || mode.value === 'spectator') applyState(payload?.state)
    return
  }
  if (event === 'rejected' && mode.value === 'guest') {
    showNotice(payload?.message || '房主没有接受这次操作')
    return
  }
  if (mode.value !== 'host') return
  const slot = Number(peerSlots[peerId])
  if (!slot) return
  if (event === 'discard') {
    if (match.value.phase !== 'discard' || match.value.turn !== slot) return
    const out = discardTile(match.value, slot, payload?.tileId)
    if (out.ok) afterEngine()
    else lan.send('rejected', { message: out.error }, peerId)
    return
  }
  if (event === 'claim') {
    if (match.value.phase !== 'claim') return
    const out = respondClaim(match.value, slot, {
      type: payload?.type,
      tiles: Array.isArray(payload?.tiles) ? payload.tiles : [],
    })
    if (out.ok) {
      if (out.allResponded) {
        resolveClaims(match.value)
        sfx(payload?.type === 'hu' ? 'win' : 'tick')
      }
      afterEngine()
    }
    return
  }
  if (event === 'self-hu') {
    if (match.value.phase !== 'discard' || match.value.turn !== slot) return
    const out = selfHu(match.value, slot)
    if (out.ok) {
      sfx('win')
      afterEngine()
    }
    return
  }
  if (event === 'self-gang') {
    if (match.value.phase !== 'discard' || match.value.turn !== slot) return
    const out = selfGang(match.value, slot, payload?.tileId, payload?.type)
    if (out.ok) {
      sfx('capture')
      afterEngine()
    }
    return
  }
  if (event === 'rematch-request' && match.value.phase === 'finished') {
    startHostedMatch()
  }
}

function handleLanPeer(payload) {
  if (payload.type === 'spectator-joined') {
    if (mode.value === 'host') lan.sendSpectators('start', spectatorStartPayload())
    return
  }
  if (payload.type !== 'left' || mode.value !== 'host') return
  if (match.value.phase === 'finished') {
    roomBroken.value = true
    return
  }
  const slot = Number(peerSlots[payload.peerId] ?? 0)
  roomBroken.value = true
  match.value.phase = 'finished'
  match.value.result = {
    winner: null,
    draw: true,
    label: slot ? `${playerName(slot)} 离开了房间` : '玩家离开了房间',
    score: 0,
  }
  afterEngine()
}

function handleLanClosed(reason) {
  if (mode.value !== 'guest' && mode.value !== 'spectator') return
  roomBroken.value = true
  if (match.value.phase === 'finished') return
  match.value.phase = 'finished'
  match.value.result = { winner: null, draw: true, label: reason || '与房主的连接已断开', score: 0 }
  checkFinish()
}

function closeLanModal() {
  lanOpen.value = false
  inviteRoom.value = ''
  if (mode.value === 'solo' && lan.state.mode) lan.leave()
}

function openLan() {
  if (mode.value !== 'solo') return
  lanOpen.value = true
}

async function leaveOnline() {
  await lan.leave()
  roomBroken.value = false
  soloDealer.value = 0
  startSolo()
  showNotice('已回到单机练习桌', 1400)
}

function restartGame() {
  if (mode.value === 'spectator') {
    showNotice('观战中不能操作牌局', 1400)
    return
  }
  if (mode.value === 'guest') {
    if (match.value.phase !== 'finished') {
      showNotice('本局结束后才能申请重开', 1400)
      return
    }
    lan.send('rematch-request', {})
    result.value.show = false
    showNotice('已请求重开，等待房主确认…')
    return
  }
  if (roomBroken.value) {
    showNotice('已有玩家离开，请退出联机重新开房', 1600)
    return
  }
  if (mode.value === 'host') startHostedMatch()
  else startSolo(true)
}

function onKeyDown(event) {
  const tag = event.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (event.key === 'Enter') {
    if (isMyTurn.value && selectedId.value) {
      event.preventDefault()
      discardSelected()
    }
  } else if (event.key === 'Escape') {
    selectedId.value = null
    sfx('tick')
  } else if (event.key === 'h' || event.key === 'H') {
    event.preventDefault()
    hintDiscard()
  }
}

onMounted(() => {
  const invite = readOnlineInvite()
  if (invite) {
    inviteRoom.value = invite
    lanOpen.value = true
  }
  startSolo()
  offLanMessage = lan.onMessage(handleLanMessage)
  offLanPeer = lan.onPeer(handleLanPeer)
  offLanClosed = lan.onClosed(handleLanClosed)
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  clearTimers()
  offLanMessage?.()
  offLanPeer?.()
  offLanClosed?.()
  if (lan.state.mode) lan.leave()
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <GameShell :game="props.game" class="compact-landscape" :audience="mode === 'host' ? lan.state.spectators : 0" @back="$emit('back')">
    <template #actions>
      <button v-if="mode === 'solo'" class="btn btn-sm" type="button" @click="openLan">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <circle cx="9" cy="9" r="6.2" stroke="currentColor" stroke-width="1.2" />
          <path d="M2.8 9h12.4M9 2.8c1.8 1.8 2.7 3.9 2.7 6.2S10.8 13.4 9 15.2C7.2 13.4 6.3 11.3 6.3 9S7.2 4.6 9 2.8Z" stroke="currentColor" stroke-width="1.1" />
        </svg>
        四人联机
      </button>
      <button v-else class="btn btn-sm" type="button" @click="leaveOnline">退出联机</button>
      <button v-if="mode !== 'spectator'" class="btn btn-sm" :class="{ 'auto-on': auto }" type="button" @click="toggleAuto">
        {{ auto ? '取消托管' : '托管' }}
      </button>
      <button class="btn btn-sm" type="button" @click="restartGame">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M14.5 6A6 6 0 1 0 15 10M14.5 3v3.2h-3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        {{ mode === 'guest' ? '申请重开' : mode === 'spectator' ? '观战中' : '重新开局' }}
      </button>
    </template>

    <div class="play-layout">
      <section class="play-main mj-main">
        <div class="mj-felt">
        <div class="mj-table">
          <div v-if="mode === 'spectator'" class="mj-spectator-badge">观战中 · 房主视角 · 不能操作</div>

          <div class="seat seat-top" :class="{ active: phase === 'discard' && turn === topIndex }">
            <div class="seat-avatar p2"><span>{{ avatarOf(topIndex) }}</span></div>
            <div class="seat-info">
              <span class="seat-name">{{ playerName(topIndex) }}</span>
              <span class="seat-count">剩 {{ counts[topIndex] }} 张</span>
              <span class="seat-hand" aria-hidden="true">
                <i v-for="n in counts[topIndex]" :key="n"></i>
              </span>
            </div>
            <div class="meld-row">
              <span v-for="(meld, index) in match.melds[topIndex]" :key="index" class="meld">
                <span class="meld-label">{{ meldLabel(meld) }}</span>
                <MahjongTile v-for="tile in meld.tiles" :key="tile.id" :tile="tile" small />
              </span>
            </div>
          </div>

          <div class="seat seat-left" :class="{ active: phase === 'discard' && turn === leftIndex }">
            <div class="seat-avatar p1"><span>{{ avatarOf(leftIndex) }}</span></div>
            <div class="seat-info">
              <span class="seat-name">{{ playerName(leftIndex) }}</span>
              <span class="seat-count">剩 {{ counts[leftIndex] }} 张</span>
              <span class="seat-hand" aria-hidden="true">
                <i v-for="n in counts[leftIndex]" :key="n"></i>
              </span>
            </div>
            <div class="meld-row">
              <span v-for="(meld, index) in match.melds[leftIndex]" :key="index" class="meld">
                <span class="meld-label">{{ meldLabel(meld) }}</span>
                <MahjongTile v-for="tile in meld.tiles" :key="tile.id" :tile="tile" small />
              </span>
            </div>
          </div>

          <div class="seat seat-right" :class="{ active: phase === 'discard' && turn === rightIndex }">
            <div class="seat-avatar p3"><span>{{ avatarOf(rightIndex) }}</span></div>
            <div class="seat-info">
              <span class="seat-name">{{ playerName(rightIndex) }}</span>
              <span class="seat-count">剩 {{ counts[rightIndex] }} 张</span>
              <span class="seat-hand" aria-hidden="true">
                <i v-for="n in counts[rightIndex]" :key="n"></i>
              </span>
            </div>
            <div class="meld-row">
              <span v-for="(meld, index) in match.melds[rightIndex]" :key="index" class="meld">
                <span class="meld-label">{{ meldLabel(meld) }}</span>
                <MahjongTile v-for="tile in meld.tiles" :key="tile.id" :tile="tile" small />
              </span>
            </div>
          </div>

          <div class="mj-center">
            <div class="wall-badge">
              <span>牌墙</span>
              <strong>{{ wallCount }}</strong>
              <span>张</span>
            </div>
            <div class="turn-line">
              <span v-if="phase === 'claim'">等待响应</span>
              <span v-else-if="isMyTurn">轮到你摸打</span>
              <span v-else>{{ currentName }} 摸打中</span>
            </div>
            <div class="dealer-line">庄家 · {{ playerName(match.dealer) }}{{ match.dealer === myIndex ? '（你）' : '' }}</div>
            <div v-if="lastDiscard" class="last-discard">
              <span>{{ displayName(lastDiscard.player) }} 打出</span>
              <MahjongTile :tile="lastDiscard.tile" small />
            </div>
          </div>

          <div class="mj-river" :class="{ 'is-empty': !match.discards.length }">
            <div v-for="index in 4" :key="index" class="river-row">
              <span class="river-name">{{ index - 1 === myIndex ? '你' : playerName(index - 1) }}</span>
              <div class="river-tiles">
                <MahjongTile
                  v-for="entry in discardsFor(index - 1)"
                  :key="`${entry.player}-${entry.tile.id}`"
                  :tile="entry.tile"
                  small
                  :class="{ 'last-river': entry.tile.id === lastDiscardId }"
                />
              </div>
            </div>
          </div>

          <Transition name="fade">
            <div v-if="notice" class="table-notice">{{ notice }}</div>
          </Transition>
        </div>

        <div class="mj-melds">
          <span class="meld-title">你的副露</span>
          <span v-if="!myMelds.length" class="meld-empty">门前清</span>
          <span v-for="(meld, index) in myMelds" :key="index" class="meld">
            <span class="meld-label">{{ meldLabel(meld) }}</span>
            <MahjongTile v-for="tile in meld.tiles" :key="tile.id" :tile="tile" small />
          </span>
          <span v-if="myFlowers.length" class="flower-row">
            <span class="meld-label">花</span>
            <em v-for="tile in myFlowers" :key="tile.id">{{ tileLabel(tile) }}</em>
          </span>
        </div>

        <div class="hand-area">
            <div class="hand-head">
              <div class="hand-title">
                <span class="eyebrow">YOUR HAND</span>
                <strong>{{ hand.length }}</strong>
                <span>张</span>
              </div>
              <div class="hand-head-right">
                <span class="selected-status">
                  {{ selectedTile ? `已选 ${tileLabel(selectedTile)}${selectedSafety ? ' · ' + selectedSafety : ''}` : '点击手牌选择' }}
                </span>
              </div>
            </div>

          <div v-if="waitingTiles.length" class="waiting-row">
            <span class="waiting-label">听牌</span>
            <span v-for="tile in waitingTiles" :key="`${tile.suit}${tile.rank}`" class="waiting-tile">
              {{ tile.label }}<b>{{ tile.remaining }}</b>
            </span>
            <em v-if="waitingTiles.every((tile) => !tile.remaining)">已绝张</em>
          </div>

          <div class="hand-cards">
            <MahjongTile
              v-for="tile in hand"
              :key="tile.id"
              :tile="tile"
              :selected="selectedId === tile.id"
              :disabled="!isMyTurn"
              @select="selectTile"
            />
          </div>

          <div class="mj-actions">
            <template v-if="canClaim">
              <span class="action-prompt">
                {{ displayName(claimOptions.discarder) }} 打出 {{ tileLabel(claimOptions.tile) }}
              </span>
              <button v-if="claimOptions.hu" class="btn btn-primary action-hu" type="button" @click="humanClaim('hu')">胡</button>
              <button v-if="claimOptions.gang" class="btn action-gang" type="button" @click="humanClaim('gang')">杠</button>
              <button v-if="claimOptions.peng" class="btn action-peng" type="button" @click="humanClaim('peng')">碰</button>
              <button
                v-for="(option, index) in claimOptions.chi"
                :key="index"
                class="btn action-chi"
                type="button"
                @click="humanClaim('chi', option)"
              >
                吃 {{ tileText(option) }}
              </button>
              <button class="btn action-pass" type="button" @click="humanClaim('pass')">过</button>
            </template>

            <template v-else-if="phase === 'claim' && claimOptions && (claimOptions.responded || claimSubmitted)">
              <span class="action-prompt muted">已响应，等待其他玩家…</span>
            </template>

            <template v-else-if="isMyTurn">
              <span v-if="mustDiscardMissing" class="action-prompt missing-prompt">请先打完定缺的{{ missingSuitLabel }}</span>
              <span v-else-if="selectedTile" class="action-prompt">{{ tileLabel(selectedTile) }} · {{ selectedSafety }}</span>
              <button v-if="selfOptions?.hu" class="btn btn-primary action-hu" type="button" @click="humanSelfHu">自摸</button>
              <button
                v-for="(gang, index) in selfOptions?.gangs ?? []"
                :key="index"
                class="btn action-gang"
                type="button"
                @click="humanSelfGang(gang)"
              >
                杠 {{ tileLabel(gang.tile) }}
              </button>
              <button class="btn mj-hint" type="button" @click="hintDiscard">提示</button>
              <button class="btn btn-primary action-discard" type="button" :disabled="!selectedId" @click="discardSelected">
                打出
              </button>
            </template>

            <template v-else>
              <span class="action-prompt muted">
                <template v-if="phase === 'claim'">等待其他玩家响应…</template>
                <template v-else>{{ currentName }} 正在摸打…</template>
              </span>
            </template>
          </div>
        </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>本局</span><span>{{ mode === 'solo' ? 'SOLO' : 'LAN · 4P' }}</span></div>
          <div v-if="mode === 'solo'" class="variant-picker">
            <span class="label">玩法</span>
            <select v-model="variant" @change="changeVariant">
              <option v-for="item in MAHJONG_VARIANTS" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
          </div>
          <div v-else class="side-row"><span class="label">玩法</span><span class="value">{{ variantConfig.name }}</span></div>
          <div class="side-row"><span class="label">你的座位</span><span class="value">{{ ['东','南','西','北'][myIndex] }}</span></div>
          <div class="side-row"><span class="label">庄家</span><span class="value">{{ playerName(match.dealer) }}{{ match.dealer === myIndex ? '（你）' : '' }}</span></div>
          <div class="side-row"><span class="label">牌墙</span><span class="value">{{ wallCount }} 张</span></div>
          <div class="side-row"><span class="label">手牌</span><span class="value">{{ hand.length }} 张</span></div>
          <div class="side-row"><span class="label">副露</span><span class="value">{{ myMelds.length }} 组</span></div>
          <div v-if="myFlowers.length" class="side-row"><span class="label">花牌</span><span class="value">{{ myFlowers.map((tile) => tileLabel(tile)).join('、') }}</span></div>
          <div v-if="missingSuit" class="side-row">
            <span class="label">定缺</span>
            <span class="value missing-suit-value">{{ missingSuitLabel }}{{ mustDiscardMissing ? ' · 先打完' : ' · 已完成' }}</span>
          </div>
          <div class="role-line">
            <span class="role-chip landlord">{{ variantConfig.name }}</span>
            <span class="role-chip farmer">{{ variantConfig.short }}</span>
          </div>
        </div>

        <div class="side-card">
          <div class="side-card-title"><span>牌桌</span><span>TURN</span></div>
          <div class="turn-list">
            <div v-for="index in 4" :key="index" class="turn-row" :class="{ current: turn === index - 1 && phase !== 'finished' }">
              <span class="turn-dot"></span>
              <span>{{ index - 1 === myIndex ? '你' : playerName(index - 1) }}</span>
              <em>{{ counts[index - 1] }} 张</em>
            </div>
          </div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>规则</span><span>RULES</span></div>
          <p>{{ variantConfig.name }}：{{ variantConfig.description }}</p>
          <p v-if="variantConfig.missingSuit">定缺花色自动分配；定缺牌打完前不能吃碰杠胡，也不能先打其他花色。</p>
          <p v-if="variantConfig.scoring === 'guobiao'">采用简化算番：8 番底分 + 自摸、门前清、清一色、混一色、七对、断幺、杠、箭刻等常见番型。</p>
          <p v-if="variantConfig.allowChi">支持吃、碰、明杠、暗杠、补杠；胡 &gt; 杠 &gt; 碰 &gt; 吃。牌墙摸完则流局。</p>
          <p v-else>四川麻将不吃牌，只能碰、杠、胡；胡 &gt; 杠 &gt; 碰。牌墙摸完则流局。</p>
          <p>选牌后会显示已现/生张/绝张；「提示」会推荐一张弃牌。Enter 打出，Esc 取消，H 提示。</p>
          <p>联机时房主统一校验，手牌只同步给你自己的设备。</p>
        </div>
      </aside>
    </div>

    <LanModal v-if="lanOpen" :game="props.game" :max-peers="3" :initial-room="inviteRoom" @close="closeLanModal" @start="beginHostedGame" />
    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="resultLines"
      @restart="restartGame"
      @home="$emit('back')"
    />
  </GameShell>

  <div class="mobile-game-config">
    <button
      class="mobile-auto-toggle"
      :class="{ active: auto }"
      type="button"
      :aria-label="auto ? '取消托管' : '开启托管'"
      :aria-pressed="auto"
      :title="auto ? '取消托管' : '开启托管'"
      @click="toggleAuto"
    >
      {{ auto ? '取消' : '托管' }}
    </button>
    <button type="button" aria-label="麻将配置" title="麻将配置" @click="mobileConfigOpen = true">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="3.1" stroke="currentColor" stroke-width="1.35" />
        <path d="M19.3 13.3a7.7 7.7 0 0 0 0-2.6l1.7-1.3-1.9-3.3-2 .8a7.5 7.5 0 0 0-2.2-1.3l-.3-2.1h-3.8l-.3 2.1a7.5 7.5 0 0 0-2.2 1.3l-2-.8-1.9 3.3 1.7 1.3a7.7 7.7 0 0 0 0 2.6l-1.7 1.3 1.9 3.3 2-.8a7.5 7.5 0 0 0 2.2 1.3l.3 2.1h3.8l.3-2.1a7.5 7.5 0 0 0 2.2-1.3l2 .8 1.9-3.3-1.7-1.3Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" />
      </svg>
    </button>
  </div>

  <BaseModal v-if="mobileConfigOpen" title="麻将配置" eyebrow="SETTINGS" @close="mobileConfigOpen = false">
    <div class="mobile-config-row">
      <span>玩法</span>
      <select v-if="mode === 'solo'" v-model="variant" @change="changeVariant">
        <option v-for="item in MAHJONG_VARIANTS" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
      <strong v-else>{{ variantConfig.name }}</strong>
    </div>
    <div v-if="mode === 'solo'" class="mobile-config-row">
      <span>联机</span>
      <button class="btn btn-sm" type="button" @click="openLan(); mobileConfigOpen = false">四人联机</button>
    </div>
    <div class="mobile-config-row">
      <span>重新开局</span>
      <button class="btn btn-sm" type="button" @click="restartGame(); mobileConfigOpen = false">重新开局</button>
    </div>
    <div class="mobile-config-rules">
      <h4>规则</h4>
      <p v-for="rule in props.game.rules" :key="rule">{{ rule }}</p>
    </div>
  </BaseModal>

  <LandscapeGate game-name="麻将" />
</template>

<style scoped>
.mj-main {
  padding: 14px;
}

.mj-felt {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(var(--line-rgb), 0.11);
  border-radius: 18px;
  background:
    radial-gradient(520px 300px at 50% 35%, rgba(64, 141, 105, 0.3), transparent 70%),
    radial-gradient(520px 360px at 50% 110%, rgba(18, 48, 35, 0.9), transparent 75%),
    linear-gradient(155deg, #1c4735, #143729 48%, #0e2a1f);
  box-shadow: inset 0 0 90px rgba(0, 0, 0, 0.35);
}

.mj-felt::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  opacity: 0.13;
  background-image:
    linear-gradient(30deg, transparent 48%, rgba(213, 238, 218, 0.13) 49%, rgba(213, 238, 218, 0.13) 51%, transparent 52%),
    linear-gradient(-30deg, transparent 48%, rgba(213, 238, 218, 0.1) 49%, rgba(213, 238, 218, 0.1) 51%, transparent 52%);
  background-size: 46px 46px;
  mask-image: radial-gradient(80% 80% at 50% 40%, #000, transparent 80%);
  pointer-events: none;
}

.mj-table {
  position: relative;
  z-index: 1;
  min-height: 470px;
  overflow: hidden;
}

.mj-table::after {
  content: "麻将";
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: rgba(199, 226, 201, 0.024);
  font-family: var(--font-display);
  font-size: 170px;
  letter-spacing: 0.16em;
  white-space: nowrap;
  pointer-events: none;
}

.seat {
  position: absolute;
  z-index: 4;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 12px;
  transition: 0.25s;
}

.seat-top {
  top: 10px;
  left: 50%;
  flex-direction: column;
  align-items: center;
  transform: translateX(-50%);
}

.seat-left {
  top: 82px;
  left: 12px;
  flex-direction: column;
}

.seat-right {
  top: 82px;
  right: 12px;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
}

.seat.active {
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(9, 29, 19, 0.48);
  box-shadow: 0 0 24px rgba(82, 189, 142, 0.08);
}

.seat-avatar {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid rgba(222, 241, 226, 0.18);
  border-radius: 50%;
  background: linear-gradient(145deg, #34584a, #1a3327);
  color: #d5eadc;
  font-family: var(--font-display);
  font-size: calc((14px) * var(--text-scale, 1));
}

.seat-avatar.p1 { background: linear-gradient(145deg, #4a5140, #252c21); }
.seat-avatar.p2 { background: linear-gradient(145deg, #4a3c34, #2a211d); }
.seat-avatar.p3 { background: linear-gradient(145deg, #354b56, #1c2a31); }

.seat-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.seat-name {
  color: #dceade;
  font-size: calc((10px) * var(--text-scale, 1));
  white-space: nowrap;
}

.seat-count {
  color: rgba(195, 220, 200, 0.48);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.seat-hand {
  display: flex;
  align-items: center;
  margin-top: 4px;
  padding-left: 1px;
}

.seat-hand i {
  width: 7px;
  height: 10px;
  margin-left: -2px;
  border: 1px solid rgba(222, 197, 146, 0.34);
  border-radius: 1px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.12), transparent 45%),
    linear-gradient(155deg, #315b45, #1b3827);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
}

.seat-hand i:first-child {
  margin-left: 0;
}

.meld-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 260px;
}

.meld {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 3px;
  border: 1px solid rgba(216, 237, 219, 0.08);
  border-radius: 5px;
  background: rgba(7, 20, 13, 0.2);
}

.meld-label {
  color: rgba(205, 227, 209, 0.48);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
}

.flower-row {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 4px;
  border: 1px solid rgba(var(--gold-rgb), 0.16);
  border-radius: 5px;
  background: rgba(var(--gold-rgb), 0.05);
}

.flower-row em {
  color: var(--gold);
  font-size: calc((9px) * var(--text-scale, 1));
  font-style: normal;
}

.mj-center {
  position: absolute;
  top: 47%;
  left: 50%;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.wall-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: 5px 10px;
  border: 1px solid rgba(var(--gold-rgb), 0.24);
  border-radius: 999px;
  background: rgba(7, 20, 13, 0.55);
  color: rgba(226, 211, 174, 0.7);
  font-size: calc((8px) * var(--text-scale, 1));
}

.wall-badge strong {
  color: #e6d2a5;
  font-family: var(--font-mono);
  font-size: calc((15px) * var(--text-scale, 1));
  font-weight: 400;
}

.turn-line {
  color: rgba(196, 220, 201, 0.42);
  font-size: calc((9px) * var(--text-scale, 1));
}

.last-discard {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  background: rgba(7, 20, 13, 0.45);
  color: rgba(226, 239, 229, 0.42);
  font-size: calc((8px) * var(--text-scale, 1));
}

.mj-river {
  position: absolute;
  right: 14%;
  bottom: 8px;
  left: 14%;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(7, 20, 13, 0.16);
}

.river-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
}

.mj-river.is-empty {
  display: none;
}

.river-name {
  flex: 0 0 auto;
  width: 34px;
  overflow: hidden;
  color: rgba(205, 227, 209, 0.36);
  font-size: calc((8px) * var(--text-scale, 1));
  white-space: nowrap;
  text-overflow: ellipsis;
}

.river-tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
}

.river-tiles :deep(.mj-tile) {
  width: 22px;
  height: 30px;
  border-radius: 2px;
}

.river-tiles :deep(.mj-tile .mj-rank) {
  font-size: calc((9px) * var(--text-scale, 1));
}

.river-tiles :deep(.mj-tile .mj-suit) {
  font-size: calc((6px) * var(--text-scale, 1));
}

.river-tiles :deep(.mj-tile.last-river) {
  outline: 1px solid rgba(239, 203, 132, 0.8);
  outline-offset: 1px;
}

.table-notice {
  position: absolute;
  top: 68px;
  left: 50%;
  z-index: 10;
  transform: translateX(-50%);
  padding: 6px 13px;
  border: 1px solid rgba(var(--gold-rgb), 0.25);
  border-radius: 999px;
  background: rgba(7, 20, 13, 0.82);
  color: #e1cfaa;
  font-size: calc((9px) * var(--text-scale, 1));
  white-space: nowrap;
  backdrop-filter: blur(8px);
}

.mj-melds {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 35px;
  padding: 8px 16px 2px;
}

.meld-title {
  margin-right: 2px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.meld-empty {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.hand-area {
  position: relative;
  z-index: 1;
  padding: 4px 14px 14px;
}

.hand-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 4px 8px;
}

.hand-title {
  display: flex;
  align-items: baseline;
  gap: 5px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.hand-title strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((18px) * var(--text-scale, 1));
  font-weight: 400;
}

.waiting-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding: 0 4px 7px;
}

.waiting-label {
  color: var(--gold);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.12em;
}

.waiting-tile {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 5px;
  border: 1px solid rgba(var(--gold-rgb), 0.2);
  border-radius: 4px;
  background: rgba(var(--gold-rgb), 0.07);
  color: var(--text-soft);
  font-size: calc((9px) * var(--text-scale, 1));
}

.waiting-tile b {
  color: var(--gold);
  font-family: var(--font-mono);
  font-weight: 500;
}

.waiting-row em {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.dealer-line {
  margin-top: 3px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
}

.selected-status {
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
}

.hand-head-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mj-hint {
  border-color: rgba(var(--gold-rgb), 0.28);
  color: var(--gold);
}

.hand-cards {
  --tile-w: clamp(38px, 4.4vw, 56px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  min-height: calc(var(--tile-w) * 1.35 + 18px);
  padding: 16px 4px 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.hand-cards::-webkit-scrollbar {
  display: none;
}

.hand-cards :deep(.mj-tile) {
  margin-left: 0;
}

.mj-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 7px;
  min-height: 42px;
  padding: 7px 4px 1px;
}

.variant-picker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid var(--line);
}

.variant-picker .label {
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
}

.variant-picker select {
  height: 28px;
  padding: 0 7px;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  outline: none;
  background: var(--field-bg);
  color: var(--text);
  font-size: calc((10px) * var(--text-scale, 1));
}

.missing-suit-value {
  color: var(--gold) !important;
}

.missing-prompt {
  color: var(--gold);
}

.action-prompt {
  margin-right: auto;
  color: rgba(217, 235, 219, 0.58);
  font-size: calc((10px) * var(--text-scale, 1));
}

.action-prompt.muted {
  color: var(--faint);
}

.action-hu {
  border-color: rgba(var(--gold-rgb), 0.45);
  background: rgba(var(--gold-rgb), 0.12);
  color: #ecd4a2;
}

.action-gang {
  border-color: rgba(var(--accent-rgb), 0.28);
  color: #a7d8bb;
}

.action-peng {
  border-color: rgba(139, 186, 220, 0.3);
  color: #b7d6ea;
}

.action-chi {
  color: #d8d0bb;
}

.action-pass {
  color: var(--faint);
}

.turn-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.turn-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 6px;
  border-radius: 5px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
}

.turn-row.current {
  background: rgba(var(--accent-rgb), 0.07);
  color: var(--text);
}

.turn-row em {
  margin-left: auto;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.turn-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(196, 220, 201, 0.22);
}

.turn-row.current .turn-dot {
  background: var(--jade);
  box-shadow: 0 0 7px rgba(var(--accent-rgb), 0.5);
}

.tip-card p {
  margin-bottom: 8px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.7;
}

.tip-card p:last-child {
  margin-bottom: 0;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s, transform 0.25s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -5px);
}

@media (max-width: 680px) {
  .mj-main {
    padding: 8px;
  }

  .mj-table {
    min-height: 430px;
  }

  .seat-left,
  .seat-right {
    top: 74px;
    padding: 3px;
  }

  .meld-row {
    max-width: 110px;
  }

  .mj-river {
    right: 4%;
    left: 4%;
  }

  .hand-cards {
    --tile-w: clamp(30px, 7.8vw, 38px);
    justify-content: flex-start;
    padding-left: 2px;
    scroll-snap-type: x proximity;
    -webkit-overflow-scrolling: touch;
  }

  .hand-cards :deep(.mj-tile) {
    --tile-w: clamp(30px, 7.8vw, 38px);
    scroll-snap-align: start;
  }

  .hand-area {
    padding-bottom: calc(78px + env(safe-area-inset-bottom));
  }

  .mj-actions {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 75;
    justify-content: center;
    min-height: 58px;
    padding: 8px 14px calc(8px + env(safe-area-inset-bottom));
    border-top: 1px solid rgba(var(--line-rgb), 0.1);
    background: var(--dock-bg);
    backdrop-filter: blur(16px);
  }

  .play-layout {
    padding-bottom: calc(84px + env(safe-area-inset-bottom));
  }

  .action-prompt {
    width: 100%;
    margin-right: 0;
    text-align: center;
  }
}

@media (max-width: 900px) {
  .play-layout {
    grid-template-columns: 1fr;
  }

  .play-side {
    display: none;
  }
}

@media (orientation: landscape) and (max-height: 500px) {
  .play-layout {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    height: calc(100dvh - 20px - env(safe-area-inset-top));
    padding-bottom: 0;
  }

  .mj-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 4px 6px;
  }

  .mj-table {
    flex: 1;
    min-height: 0;
  }

  .mj-felt {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .mj-center {
    top: 60%;
  }

  .hand-area {
    flex: 0 0 auto;
    padding: 4px 10px 8px;
  }

  .hand-head {
    display: none;
  }

  .hand-cards {
    --tile-w: clamp(27px, 4.3vw, 38px);
    justify-content: flex-start;
    min-height: calc(var(--tile-w) * 1.35 + 8px);
    padding: 6px 2px 0;
  }

  .hand-cards :deep(.mj-tile) {
    --tile-w: clamp(27px, 4.3vw, 38px);
  }

  .play-layout {
    padding-bottom: 0;
  }
}
.mj-spectator-badge {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 4;
  transform: translateX(-50%);
  padding: 4px 10px;
  border: 1px solid rgba(var(--gold-rgb), 0.28);
  border-radius: 999px;
  background: rgba(10, 17, 13, 0.72);
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  pointer-events: none;
}

.auto-on {
  border-color: rgba(var(--gold-rgb), 0.48);
  background: rgba(var(--gold-rgb), 0.08);
  color: var(--gold);
}
</style>
