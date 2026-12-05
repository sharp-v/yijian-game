<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import BaseModal from '../components/BaseModal.vue'
import LanModal from '../components/LanModal.vue'
import PlayingCard from '../components/PlayingCard.vue'
import {
  beats,
  cardLabel,
  choosePlay,
  classify,
  createGame,
  decideBid,
  describeCombo,
  getMultiplier,
  getPlayableOptions,
  passTurn,
  placeBid,
  playCards,
  RANK_LABELS,
} from '../games/doudizhu'
import { recordPlay, recordResult } from '../lib/stats'
import { useLan } from '../lib/lan'
import { canonicalNames } from '../lib/names'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

const emit = defineEmits(['exit'])

const lan = useLan()
const lanOpen = ref(true)
const active = ref(false)
const role = ref(null)
const auto = ref(false)
const mobileConfigOpen = ref(false)
const mySlot = ref(0)
const myIndex = ref(0)
const names = ref(['房主', '玩家一', '玩家二'])
const game = ref(blankGame())
const remoteCounts = ref([0, 0, 0])
const selectedIds = ref([])
const messages = reactive({ 0: '', 1: '', 2: '' })
const notice = ref('')
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)
const roomBroken = ref(false)
const showCounter = ref(true)
const hintOptions = ref([])
const hintIndex = ref(0)

let peerSlots = {}
let resultTimer = null
let noticeTimer = null
let autoTimer = null
let offLanMessage = null
let offLanPeer = null
let offLanClosed = null

function blankGame() {
  const fresh = createGame()
  fresh.hands = [[], [], []]
  return fresh
}

const phase = computed(() => game.value.phase)
const hand = computed(() => game.value.hands[myIndex.value] ?? [])
const counts = computed(() =>
  role.value === 'guest' || role.value === 'spectator'
    ? remoteCounts.value
    : game.value.hands.map((cards) => cards.length),
)
const leftIndex = computed(() => (myIndex.value + 2) % 3)
const rightIndex = computed(() => (myIndex.value + 1) % 3)
const myRole = computed(() => {
  if (role.value === 'spectator') return game.value.landlord === null ? '待定' : '观战'
  if (game.value.landlord === null) return '待定'
  return game.value.landlord === myIndex.value ? '地主' : '农民'
})
const selectedCards = computed(() => hand.value.filter((card) => selectedIds.value.includes(card.id)))
const selectedCombo = computed(() => classify(selectedCards.value))
const previousCombo = computed(() => game.value.lastPlay?.combo ?? null)
const myTurn = computed(
  () =>
    active.value &&
    role.value !== 'spectator' &&
    phase.value === 'playing' &&
    game.value.current === myIndex.value &&
    !game.value.winner,
)
const canPass = computed(
  () => myTurn.value && Boolean(game.value.lastPlay) && game.value.lastPlay.player !== myIndex.value,
)
const canPlay = computed(
  () => myTurn.value && Boolean(selectedCombo.value) && beats(selectedCombo.value, previousCombo.value),
)
const multiplier = computed(() => getMultiplier(game.value))
const landlordRevealed = computed(() => game.value.landlord !== null)
const currentName = computed(() => playerName(game.value.current))
const lastPlay = computed(() => game.value.lastPlay)
const counterItems = computed(() => {
  const totals = {}
  for (let rank = 3; rank <= 15; rank += 1) totals[rank] = 4
  totals[16] = 1
  totals[17] = 1
  const seenIds = new Set([
    ...hand.value.map((card) => card.id),
    ...game.value.bottom.map((card) => card.id),
    ...game.value.history
      .filter((entry) => entry.type === 'play')
      .flatMap((entry) => entry.cards.map((card) => card.id)),
  ])
  return Object.keys(totals)
    .map(Number)
    .sort((a, b) => b - a)
    .map((rank) => ({
      rank,
      label: rank === 16 ? '小王' : rank === 17 ? '大王' : RANK_LABELS[rank],
      count: Math.max(
        0,
        totals[rank] - [...seenIds].filter((id) => id.startsWith(`${rank}-`) || id === `joker-${rank === 16 ? 'small' : 'big'}`).length,
      ),
    }))
})

const selectedStatus = computed(() => {
  if (!selectedCards.value.length) return '选择手牌后点击出牌'
  if (!selectedCombo.value) return `已选 ${selectedCards.value.length} 张 · 牌型不合法`
  if (previousCombo.value && !beats(selectedCombo.value, previousCombo.value)) {
    return `已选 ${selectedCards.value.length} 张 · ${selectedCombo.value.label}，压不过`
  }
  return `已选 ${selectedCards.value.length} 张 · ${describeCombo(selectedCombo.value)}`
})

const historyEntries = computed(() =>
  game.value.history
    .filter((entry) => entry.type === 'play' || entry.type === 'pass')
    .slice(-8)
    .reverse(),
)

const resultLines = computed(() => {
  if (!result.value.show) return []
  return [
    { label: '你的身份', value: myRole.value },
    { label: '底分', value: `${game.value.baseScore} 分` },
    { label: '倍数', value: `× ${multiplier.value}` },
    { label: '获胜方', value: game.value.winnerSide === 'landlord' ? '地主' : '农民' },
  ]
})

function playerName(index) {
  return names.value[index] ?? `玩家${index + 1}`
}

function displayName(index) {
  if (role.value === 'spectator') return playerName(index)
  return index === myIndex.value ? '你' : playerName(index)
}

function avatarOf(index) {
  return ['房', '一', '二'][index] ?? '牌'
}

function bidLabel(index) {
  const bid = game.value.bids[index]
  if (bid === null || bid === undefined) return ''
  return bid === 0 ? '不叫' : `叫${bid}分`
}

function clearMessages() {
  messages[0] = ''
  messages[1] = ''
  messages[2] = ''
}

function showNotice(message, duration = 1800) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, duration)
}

function clearTimers() {
  if (resultTimer) clearTimeout(resultTimer)
  if (noticeTimer) clearTimeout(noticeTimer)
  if (autoTimer) clearTimeout(autoTimer)
  resultTimer = null
  noticeTimer = null
  autoTimer = null
}

function snapshotFor(slot) {
  const state = game.value
  return {
    phase: state.phase,
    bids: [...state.bids],
    highestBid: state.highestBid,
    highestPlayer: state.highestPlayer,
    bidTurn: state.bidTurn,
    current: state.current,
    landlord: state.landlord,
    bottom: state.bottom,
    lastPlay: state.lastPlay,
    passCount: state.passCount,
    winner: state.winner,
    winnerSide: state.winnerSide,
    baseScore: state.baseScore,
    bombs: state.bombs,
    turnCount: state.turnCount,
    history: state.history,
    hand: (state.hands[slot] ?? []).map((card) => ({ ...card })),
    handCounts: state.hands.map((cards) => cards.length),
    messages: [messages[0], messages[1], messages[2]],
    names: [...names.value],
  }
}

function applyState(state) {
  if (!state) return
  const target = game.value
  target.phase = state.phase
  target.bids = [...state.bids]
  target.highestBid = state.highestBid
  target.highestPlayer = state.highestPlayer
  target.bidTurn = state.bidTurn
  target.current = state.current
  target.landlord = state.landlord
  target.bottom = state.bottom
  target.lastPlay = state.lastPlay
  target.passCount = state.passCount
  target.winner = state.winner
  target.winnerSide = state.winnerSide
  target.baseScore = state.baseScore
  target.bombs = state.bombs
  target.turnCount = state.turnCount
  target.history = Array.isArray(state.history) ? state.history : []
  target.hands = [[], [], []]
  target.hands[myIndex.value] = (state.hand ?? []).map((card) => ({ ...card }))
  remoteCounts.value = state.handCounts ?? [0, 0, 0]
  names.value = Array.isArray(state.names) && state.names.length === 3 ? state.names : names.value
  messages[0] = state.messages?.[0] ?? ''
  messages[1] = state.messages?.[1] ?? ''
  messages[2] = state.messages?.[2] ?? ''
  selectedIds.value = selectedIds.value.filter((id) => hand.value.some((card) => card.id === id))
  notice.value = ''
  active.value = true
  if (state.phase === 'finished') finishGame()
}

function broadcastState() {
  if (role.value !== 'host') return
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
        gameId: 'doudizhu',
        slot: Number(slot),
        names: names.value,
        record,
        state: snapshotFor(Number(slot)),
      },
      peerId,
    )
  }
  lan.sendSpectators('start', spectatorStartPayload())
}

function spectatorStartPayload() {
  return {
    gameId: 'doudizhu',
    slot: 0,
    spectator: true,
    names: names.value,
    record: false,
    state: snapshotFor(0),
  }
}

function startDeal({ record = true } = {}) {
  clearTimers()
  game.value = createGame()
  selectedIds.value = []
  hintOptions.value = []
  hintIndex.value = 0
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  notice.value = ''
  clearMessages()
  if (record) recordPlay('doudizhu')
  if (role.value === 'host') broadcastStart(record)
}

function beginHostedGame() {
  if (lan.state.peers.length < 2) return
  role.value = 'host'
  active.value = true
  myIndex.value = 0
  mySlot.value = 0
  names.value = canonicalNames([
    lan.state.selfName || '房主',
    ...lan.state.peers.slice(0, 2).map((peer) => peer.name || '玩家'),
  ])
  peerSlots = {}
  roomBroken.value = false
  lan.state.peers.slice(0, 2).forEach((peer, index) => {
    peerSlots[peer.peerId] = index + 1
  })
  lanOpen.value = false
  startDeal({ record: true })
}

function beginGuestGame(payload) {
  if (!payload || (payload.gameId && payload.gameId !== 'doudizhu')) return
  clearTimers()
  const spectating = Boolean(payload.spectator || lan.state.spectator)
  role.value = spectating ? 'spectator' : 'guest'
  mySlot.value = spectating ? 0 : Number(payload.slot) || 1
  myIndex.value = mySlot.value
  names.value = payload.names ?? ['房主', '玩家一', '玩家二']
  active.value = true
  lanOpen.value = false
  roomBroken.value = false
  selectedIds.value = []
  hintOptions.value = []
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  notice.value = ''
  clearMessages()
  game.value = blankGame()
  if (payload.record && !spectating) recordPlay('doudizhu')
  applyState(payload.state)
}

function applyBid(player, value) {
  const outcome = placeBid(game.value, player, value)
  if (!outcome.ok) {
    showNotice(outcome.reason)
    sfx('error')
    return false
  }
  messages[player] = value === 0 ? '不叫' : `叫${value}分`
  sfx('deal')
  if (outcome.status === 'all-pass') {
    showNotice('三家都不叫，重新发牌…', 1500)
    clearMessages()
    broadcastState()
    clearTimers()
    resultTimer = setTimeout(() => {
      if (role.value === 'host') startDeal({ record: false })
    }, 1400)
    return true
  }
  if (outcome.status === 'landlord') {
    const landlord = game.value.landlord
    showNotice(
      landlord === myIndex.value
        ? `你成为地主 · 底分 ${game.value.baseScore} 分`
        : `${playerName(landlord)} 成为地主 · 底分 ${game.value.baseScore} 分`,
      2000,
    )
    sfx('win')
    clearMessages()
    broadcastState()
    return true
  }
  broadcastState()
  return true
}

function humanBid(value) {
  if (phase.value !== 'bidding' || game.value.bidTurn !== myIndex.value) return
  if (role.value === 'guest') {
    lan.send('bid', { value })
    return
  }
  applyBid(myIndex.value, value)
}

function applyPlay(player, cards) {
  const wasLeading = !game.value.lastPlay
  const outcome = playCards(game.value, player, cards)
  if (!outcome.ok) {
    if (role.value === 'host' && player !== 0) {
      const peerId = Object.keys(peerSlots).find((id) => Number(peerSlots[id]) === player)
      if (peerId) lan.send('rejected', { message: outcome.reason }, peerId)
    }
    return false
  }
  if (wasLeading) clearMessages()
  messages[player] =
    outcome.combo.type === 'bomb' || outcome.combo.type === 'rocket' ? '炸弹！' : outcome.combo.label
  sfx(outcome.combo.type === 'bomb' || outcome.combo.type === 'rocket' ? 'capture' : 'deal')
  selectedIds.value = []
  hintOptions.value = []
  broadcastState()
  if (outcome.finished) finishGame()
  return true
}

function humanPlay() {
  if (!myTurn.value) return
  if (!selectedCards.value.length) {
    showNotice('先选几张牌')
    sfx('error')
    return
  }
  const combo = classify(selectedCards.value)
  if (!combo) {
    showNotice('这组牌不符合任何牌型')
    sfx('error')
    return
  }
  if (!beats(combo, previousCombo.value)) {
    showNotice(`需要压过 ${previousCombo.value?.label ?? '上家牌型'}`)
    sfx('error')
    return
  }
  if (role.value === 'guest') {
    lan.send('play', { ids: selectedCards.value.map((card) => card.id) })
    selectedIds.value = []
    hintOptions.value = []
    showNotice('出牌已发送，等待房主确认…', 1200)
    return
  }
  applyPlay(myIndex.value, selectedCards.value)
}

function applyPass(player) {
  const outcome = passTurn(game.value, player)
  if (!outcome.ok) return false
  selectedIds.value = []
  hintOptions.value = []
  messages[player] = '不要'
  sfx('tick')
  broadcastState()
  return true
}

function humanPass() {
  if (!canPass.value) return
  if (role.value === 'guest') {
    lan.send('pass', {})
    selectedIds.value = []
    hintOptions.value = []
    showNotice('已选择不要', 1100)
    return
  }
  applyPass(myIndex.value)
}

function toggleCard(card) {
  if (!myTurn.value) return
  const next = new Set(selectedIds.value)
  if (next.has(card.id)) next.delete(card.id)
  else next.add(card.id)
  selectedIds.value = [...next]
  hintOptions.value = []
  sfx('flip')
}

function hint() {
  if (!myTurn.value) return
  const options = getPlayableOptions(hand.value, previousCombo.value)
  if (!options.length) {
    showNotice('没有能压过的牌，只能不要')
    sfx('error')
    return
  }
  hintOptions.value = options
  hintIndex.value = (hintIndex.value + 1) % options.length
  const option = options[hintIndex.value]
  selectedIds.value = option.cards.map((card) => card.id)
  sfx('tick')
}

function toggleAuto() {
  auto.value = !auto.value
  showNotice(auto.value ? '已开启托管，轮到你时自动行动' : '已取消托管', 1300)
  if (auto.value) scheduleAuto(250)
  else if (autoTimer) {
    clearTimeout(autoTimer)
    autoTimer = null
  }
}

function scheduleAuto(delay = 500) {
  if (autoTimer) clearTimeout(autoTimer)
  autoTimer = null
  if (!auto.value || !active.value || roomBroken.value) return
  const state = game.value
  if (state.phase === 'bidding' && state.bidTurn === myIndex.value) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || !active.value || !myTurnReadyForBid()) return
      humanBid(decideBid(hand.value, game.value.highestBid))
    }, delay)
  } else if (state.phase === 'playing' && state.current === myIndex.value && !state.winner) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || !active.value || !myTurn.value) return
      let cards = choosePlay(game.value, myIndex.value)
      if (!cards) {
        if (game.value.lastPlay) {
          humanPass()
          return
        }
        cards = [hand.value[hand.value.length - 1]]
      }
      selectedIds.value = cards.map((card) => card.id)
      humanPlay()
    }, delay)
  }
}

function myTurnReadyForBid() {
  return active.value && game.value.phase === 'bidding' && game.value.bidTurn === myIndex.value
}

watch(
  [
    auto,
    active,
    () => phase.value,
    () => game.value.bidTurn,
    () => game.value.current,
    () => game.value.winner,
  ],
  () => scheduleAuto(),
)

function finishGame() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  const state = game.value
  const spectating = role.value === 'spectator'
  const humanWon =
    !spectating &&
    ((state.landlord === myIndex.value && state.winnerSide === 'landlord') ||
      (state.landlord !== myIndex.value && state.winnerSide === 'farmers'))
  const winnerSide = state.winnerSide === 'landlord' ? '地主' : '农民'
  if (!spectating) recordResult('doudizhu', humanWon ? 'win' : 'loss')
  sfx(spectating ? 'tick' : humanWon ? 'win' : 'lose')
  result.value = {
    show: false,
    tone: spectating ? 'draw' : humanWon ? 'win' : 'loss',
    title: spectating
      ? `${winnerSide}获胜 · 观战结束`
      : humanWon ? `${winnerSide}获胜，你赢了` : `${winnerSide}获胜，这局惜败`,
    subtitle: `${playerName(state.winner)} 先出完手牌，${winnerSide}拿下本局。`,
  }
  clearTimers()
  resultTimer = setTimeout(() => {
    result.value.show = true
  }, 620)
}

function handleResultRestart() {
  if (role.value === 'spectator') {
    showNotice('观战中不能操作牌局', 1400)
    return
  }
  if (roomBroken.value) {
    showNotice('已经有玩家离开，请退出联机重新创建房间', 1800)
    return
  }
  if (role.value === 'guest') {
    if (phase.value !== 'finished') {
      showNotice('对局结束后才能请求重开', 1400)
      return
    }
    result.value.show = false
    notice.value = '已请求重开，等待房主确认…'
    lan.send('rematch-request', {})
    return
  }
  startDeal({ record: true })
}

function handleLanMessage({ peerId, event, payload }) {
  if (event === 'start') {
    if (role.value !== 'host') beginGuestGame(payload)
    return
  }
  if (event === 'rejected') {
    showNotice(payload?.message || '房主未接受这次操作')
    return
  }
  if (event === 'state') {
    if (role.value === 'guest' || role.value === 'spectator') applyState(payload?.state)
    return
  }
  if (role.value !== 'host' || !active.value) return
  const slot = Number(peerSlots[peerId])
  if (!slot) return

  if (event === 'bid') {
    if (phase.value !== 'bidding' || game.value.bidTurn !== slot) return
    applyBid(slot, Number(payload?.value) || 0)
  } else if (event === 'play') {
    if (phase.value !== 'playing' || game.value.current !== slot) return
    const ids = Array.isArray(payload?.ids) ? payload.ids : []
    const cards = ids.map((id) => game.value.hands[slot].find((card) => card.id === id)).filter(Boolean)
    if (cards.length !== ids.length || !cards.length) {
      lan.send('rejected', { message: '牌不在手中，请重新出牌' }, peerId)
      return
    }
    applyPlay(slot, cards)
  } else if (event === 'pass') {
    if (phase.value !== 'playing' || game.value.current !== slot) return
    applyPass(slot)
  } else if (event === 'rematch-request') {
    if (phase.value === 'finished' || game.value.winner) startDeal({ record: true })
  }
}

function handleLanPeer(payload) {
  if (payload.type === 'spectator-joined') {
    if (role.value === 'host') lan.sendSpectators('start', spectatorStartPayload())
    return
  }
  if (payload.type !== 'left' || role.value !== 'host' || !active.value) return
  if (game.value.phase === 'finished') {
    roomBroken.value = true
    return
  }
  roomBroken.value = true
  const slot = Number(peerSlots[payload.peerId] ?? 0)
  const label = slot ? playerName(slot) : '玩家'
  game.value.phase = 'finished'
  resultRecorded.value = true
  result.value = {
    show: true,
    tone: 'draw',
    title: `${label} 已离开`,
    subtitle: '局域网连接已断开，房间本局结束。',
  }
}

function handleLanClosed(reason) {
  if (!active.value) return
  if (game.value.phase === 'finished') {
    roomBroken.value = true
    return
  }
  roomBroken.value = true
  game.value.phase = 'finished'
  resultRecorded.value = true
  result.value = {
    show: true,
    tone: 'draw',
    title: '联机已断开',
    subtitle: reason || '与房主的连接已断开。',
  }
}

function closeLanModal() {
  lanOpen.value = false
  if (!active.value && lan.state.mode) lan.leave()
}

async function leaveOnline() {
  await lan.leave()
  active.value = false
  emit('exit')
}

function openLan() {
  lanOpen.value = true
}

function cardSummary(cards) {
  return cards.map((card) => cardLabel(card)).join(' ')
}

onMounted(() => {
  offLanMessage = lan.onMessage(handleLanMessage)
  offLanPeer = lan.onPeer(handleLanPeer)
  offLanClosed = lan.onClosed(handleLanClosed)
  lanOpen.value = true
})

onBeforeUnmount(() => {
  clearTimers()
  offLanMessage?.()
  offLanPeer?.()
  offLanClosed?.()
  if (lan.state.mode) lan.leave()
})
</script>

<template>
  <GameShell :game="props.game" class="compact-landscape" :audience="role === 'host' ? lan.state.spectators : 0" @back="$emit('exit')">
    <template #actions>
      <button v-if="!active" class="btn btn-sm" type="button" @click="openLan">联机面板</button>
      <button v-else class="btn btn-sm" type="button" @click="leaveOnline">退出联机</button>
      <button v-if="active" class="btn btn-sm" type="button" @click="handleResultRestart">重新开局</button>
    </template>

    <div v-if="!active" class="online-setup">
      <span class="eyebrow">THREE PLAYERS · LAN</span>
      <h2>三人局域网斗地主</h2>
      <p>房主创建房间后，请两位朋友输入本机 IP、端口和口令加入。三人就位后由房主开局，手牌不互相可见。</p>
      <div class="setup-points">
        <span><i></i>房主 + 2 位玩家</span>
        <span><i></i>房主校验出牌并同步</span>
        <span><i></i>仅限同一局域网</span>
      </div>
      <div class="setup-actions">
        <button class="btn btn-primary" type="button" @click="openLan">创建 / 加入房间</button>
        <button class="btn" type="button" @click="$emit('exit')">返回单机版</button>
      </div>
    </div>

    <template v-else>
      <div class="play-layout">
        <section class="play-main odz-main">
          <div class="odz-felt">
          <div class="odz-table">
            <div v-if="role === 'spectator'" class="ddz-spectator-badge">观战中 · 房主视角 · 不能操作</div>
            <div class="table-top">
              <div class="bottom-zone">
                <span class="zone-label">底牌 · BOTTOM</span>
                <div class="bottom-cards">
                  <PlayingCard
                    v-for="card in game.bottom"
                    :key="card.id"
                    :card="card"
                    :face-down="!landlordRevealed"
                    mini
                  />
                </div>
              </div>
              <div v-if="landlordRevealed" class="pot-badge">
                <span>底分 {{ game.baseScore }}</span>
                <i>×</i>
                <strong>{{ multiplier }}</strong>
              </div>
              <div v-else class="pot-badge muted"><span>叫分中</span></div>
            </div>

            <div class="counter-float" :class="{ collapsed: !showCounter }">
              <button v-if="!showCounter" class="counter-reopen" type="button" @click="showCounter = true">
                记牌器
              </button>
              <template v-else>
                <div class="counter-head">
                  <span>记牌器</span>
                  <button type="button" @click="showCounter = false">收起</button>
                </div>
                <div class="counter-chips">
                  <span v-for="item in counterItems" :key="item.rank" class="counter-chip" :class="{ empty: item.count === 0 }">
                    {{ item.label }}<b>{{ item.count }}</b>
                  </span>
                </div>
              </template>
            </div>

            <div class="seat seat-left" :class="{ active: phase === 'playing' && game.current === leftIndex && !game.winner }">
              <div class="seat-avatar p2" :class="{ landlord: game.landlord === leftIndex }">
                <span>{{ avatarOf(leftIndex) }}</span>
                <i v-if="game.landlord === leftIndex" class="crown">地</i>
              </div>
              <div class="seat-info">
                <span class="seat-name">{{ playerName(leftIndex) }} <em v-if="game.landlord === leftIndex">地主</em></span>
                <span class="seat-count">剩 {{ counts[leftIndex] }} 张</span>
                <span class="seat-cards" aria-hidden="true">
                  <i v-for="n in counts[leftIndex]" :key="n"></i>
                </span>
              </div>
              <span v-if="messages[leftIndex]" class="seat-bubble">{{ messages[leftIndex] }}</span>
              <span v-if="phase === 'bidding' && bidLabel(leftIndex)" class="bid-tag">{{ bidLabel(leftIndex) }}</span>
            </div>

            <div class="seat seat-right" :class="{ active: phase === 'playing' && game.current === rightIndex && !game.winner }">
              <div class="seat-avatar p1" :class="{ landlord: game.landlord === rightIndex }">
                <span>{{ avatarOf(rightIndex) }}</span>
                <i v-if="game.landlord === rightIndex" class="crown">地</i>
              </div>
              <div class="seat-info">
                <span class="seat-name">{{ playerName(rightIndex) }} <em v-if="game.landlord === rightIndex">地主</em></span>
                <span class="seat-count">剩 {{ counts[rightIndex] }} 张</span>
                <span class="seat-cards" aria-hidden="true">
                  <i v-for="n in counts[rightIndex]" :key="n"></i>
                </span>
              </div>
              <span v-if="messages[rightIndex]" class="seat-bubble">{{ messages[rightIndex] }}</span>
              <span v-if="phase === 'bidding' && bidLabel(rightIndex)" class="bid-tag">{{ bidLabel(rightIndex) }}</span>
            </div>

            <div class="table-center">
              <div v-if="phase === 'bidding'" class="bidding-panel">
                <span class="eyebrow">BIDDING</span>
                <h3>{{ game.bidTurn === myIndex ? '轮到你叫地主' : `${playerName(game.bidTurn)} 正在叫分` }}</h3>
                <p>当前最高：{{ game.highestBid ? `${game.highestBid} 分` : '无人叫分' }}</p>
                <div v-if="role !== 'spectator' && game.bidTurn === myIndex" class="bid-actions">
                  <button type="button" class="bid-pass" @click="humanBid(0)">不叫</button>
                  <button
                    v-for="value in 3"
                    :key="value"
                    type="button"
                    class="bid-score"
                    :disabled="value <= game.highestBid"
                    @click="humanBid(value)"
                  >
                    {{ value }} 分
                  </button>
                </div>
                <div v-else class="waiting-line">
                  <i class="status-dot thinking"></i>
                  等待 {{ playerName(game.bidTurn) }} 叫分
                </div>
              </div>

              <div v-else class="table-play">
                <template v-if="lastPlay">
                  <span class="play-caption">
                    {{ displayName(lastPlay.player) }} 出了
                    <strong>{{ lastPlay.combo.label }}</strong>
                  </span>
                  <div class="played-cards">
                    <PlayingCard v-for="card in lastPlay.cards" :key="card.id" :card="card" mini />
                  </div>
                </template>
                <template v-else>
                  <span class="new-trick">新一轮</span>
                  <strong class="new-trick-name">
                    {{ game.current === myIndex ? '你先出牌' : `${playerName(game.current)} 先出` }}
                  </strong>
                  <span class="new-trick-hint">上一轮的牌已经收走</span>
                </template>
                <span v-if="game.current !== myIndex" class="table-thinking">
                  <i class="status-dot thinking"></i>{{ currentName }} 正在想牌
                </span>
              </div>
            </div>

            <div class="you-strip" :class="{ active: myTurn }">
              <span class="you-avatar">{{ role === 'spectator' ? '观' : '你' }}</span>
              <div class="you-info">
                <span>{{ myRole }} · {{ hand.length }} 张</span>
                <em v-if="myTurn">轮到你出牌</em>
                <em v-else-if="phase === 'bidding'">等待叫分</em>
                <em v-else>{{ game.winner ? '对局结束' : `${currentName} 行动中` }}</em>
              </div>
            </div>

            <Transition name="fade">
              <div v-if="notice" class="table-notice">{{ notice }}</div>
            </Transition>
          </div>

          <div class="hand-area">
            <div class="hand-head">
              <div class="hand-title">
                <span class="eyebrow">YOUR HAND</span>
                <strong>{{ hand.length }}</strong>
                <span>张</span>
              </div>
              <span class="selected-status" :class="{ invalid: selectedCards.length && !selectedCombo }">{{ selectedStatus }}</span>
            </div>
            <div class="hand-cards">
              <PlayingCard
                v-for="card in hand"
                :key="card.id"
                :card="card"
                :selected="selectedIds.includes(card.id)"
                :disabled="!myTurn"
                @select="toggleCard"
              />
            </div>
            <div v-if="role !== 'spectator'" class="hand-actions">
              <div class="hand-tools">
                <button class="btn btn-sm hand-hint" type="button" :disabled="!myTurn" @click="hint">
                  提示
                </button>
                <button class="btn btn-sm auto-btn" :class="{ 'auto-on': auto }" type="button" @click="toggleAuto">
                  {{ auto ? '取消托管' : '托管' }}
                </button>
              </div>
              <div class="main-actions">
                <button class="btn pass-btn" type="button" :disabled="!canPass" @click="humanPass">不要</button>
                <button class="btn btn-primary play-btn" type="button" :disabled="!canPlay" @click="humanPlay">
                  出牌
                  <span v-if="selectedCards.length" class="play-count">{{ selectedCards.length }}</span>
                </button>
              </div>
            </div>
          </div>
          </div>
        </section>

        <aside class="play-side">
          <div class="side-card">
            <div class="side-card-title"><span>联机牌桌</span><span>LAN · 3P</span></div>
            <div class="side-row"><span class="label">你的身份</span><span class="value">{{ myRole }}</span></div>
            <div class="side-row"><span class="label">角色</span><span class="value">{{ role === 'spectator' ? '观战' : role === 'host' ? '房主' : '挑战者' }}</span></div>
            <div class="side-row"><span class="label">叫分</span><span class="value">{{ game.baseScore ? `${game.baseScore} 分` : '—' }}</span></div>
            <div class="side-row"><span class="label">倍数</span><span class="value">× {{ multiplier }}</span></div>
            <div class="side-row"><span class="label">剩余手牌</span><span class="value">{{ hand.length }} 张</span></div>
            <div class="role-line">
              <span class="role-chip landlord" :class="{ muted: game.landlord === null }">地主 {{ game.landlord === null ? '待定' : playerName(game.landlord) }}</span>
              <span class="role-chip farmer" :class="{ muted: game.landlord === null }">农民 × 2</span>
            </div>
          </div>

          <div class="side-card history-card">
            <div class="side-card-title"><span>出牌记录</span><span>{{ game.turnCount }} TURNS</span></div>
            <div v-if="!historyEntries.length" class="empty-note">牌局还没开始。<br />叫个地主吧。</div>
            <ol v-else class="ddz-history">
              <li v-for="(entry, index) in historyEntries" :key="`${entry.type}-${game.turnCount}-${index}`">
                <span class="history-player" :class="{ me: entry.player === myIndex }">{{ displayName(entry.player) }}</span>
                <template v-if="entry.type === 'pass'">
                  <span class="history-pass">不要</span>
                </template>
                <template v-else>
                  <span class="history-combo">{{ entry.combo.label }}</span>
                  <span class="history-cards" :title="cardSummary(entry.cards)">{{ cardSummary(entry.cards) }}</span>
                </template>
              </li>
            </ol>
          </div>

          <div class="side-card tip-card">
            <div class="side-card-title"><span>联机提示</span><span>LAN</span></div>
            <p>手牌只保存在各自设备上，房主只广播公共牌桌和自己的手牌。出牌由房主统一校验，避免三端状态不一致。</p>
            <p>任意玩家断线，本局会结束；重新联机请回到大厅再次创建房间。</p>
          </div>
        </aside>
      </div>
    </template>

    <LanModal v-if="lanOpen" :game="props.game" :max-peers="2" @close="closeLanModal" @start="beginHostedGame" />

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="resultLines"
      @restart="handleResultRestart"
      @home="leaveOnline"
    />
  </GameShell>

  <div class="mobile-game-config">
    <button type="button" aria-label="联机配置" title="联机配置" @click="mobileConfigOpen = true">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="3.1" stroke="currentColor" stroke-width="1.35" />
        <path d="M19.3 13.3a7.7 7.7 0 0 0 0-2.6l1.7-1.3-1.9-3.3-2 .8a7.5 7.5 0 0 0-2.2-1.3l-.3-2.1h-3.8l-.3 2.1a7.5 7.5 0 0 0-2.2 1.3l-2-.8-1.9 3.3 1.7 1.3a7.7 7.7 0 0 0 0 2.6l-1.7 1.3 1.9 3.3 2-.8a7.5 7.5 0 0 0 2.2 1.3l.3 2.1h3.8l.3-2.1a7.5 7.5 0 0 0 2.2-1.3l2 .8 1.9-3.3-1.7-1.3Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" />
      </svg>
    </button>
  </div>

  <BaseModal v-if="mobileConfigOpen" title="联机配置" eyebrow="SETTINGS" @close="mobileConfigOpen = false">
    <div class="mobile-config-row">
      <span>重新开局</span>
      <button class="btn btn-sm" type="button" @click="handleResultRestart(); mobileConfigOpen = false">重新开局</button>
    </div>
    <div class="mobile-config-rules">
      <h4>规则</h4>
      <p v-for="rule in props.game.rules" :key="rule">{{ rule }}</p>
    </div>
  </BaseModal>
</template>

<style scoped>
.online-setup {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 640px;
  margin: 60px auto;
  padding: 48px 40px;
  border: 1px solid var(--line);
  border-radius: 22px;
  background:
    radial-gradient(420px 240px at 50% 0%, rgba(64, 141, 105, 0.17), transparent 70%),
    linear-gradient(160deg, rgba(20, 34, 27, 0.92), rgba(12, 20, 16, 0.96));
  text-align: center;
  box-shadow: var(--shadow-lg);
}

.online-setup h2 {
  margin: 12px 0 6px;
  color: var(--text);
  font-size: calc((30px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.06em;
}

.online-setup p {
  max-width: 470px;
  color: var(--muted);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.9;
}

.setup-points {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 18px;
  margin: 22px 0 26px;
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
}

.setup-points span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.setup-points i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--jade);
}

.setup-actions {
  display: flex;
  gap: 9px;
}

.odz-main {
  padding: 16px;
}

.odz-felt {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(var(--line-rgb), 0.11);
  border-radius: 18px;
  background:
    radial-gradient(500px 300px at 50% 35%, rgba(64, 141, 105, 0.32), transparent 70%),
    radial-gradient(500px 350px at 50% 110%, rgba(18, 48, 35, 0.9), transparent 75%),
    linear-gradient(155deg, #1c4735, #143729 48%, #0e2a1f);
  box-shadow: inset 0 0 90px rgba(0, 0, 0, 0.35);
}

.odz-felt::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  opacity: 0.14;
  background-image:
    linear-gradient(30deg, transparent 48%, rgba(213, 238, 218, 0.13) 49%, rgba(213, 238, 218, 0.13) 51%, transparent 52%),
    linear-gradient(-30deg, transparent 48%, rgba(213, 238, 218, 0.1) 49%, rgba(213, 238, 218, 0.1) 51%, transparent 52%);
  background-size: 46px 46px;
  mask-image: radial-gradient(80% 80% at 50% 40%, #000, transparent 80%);
  pointer-events: none;
}

.odz-table {
  position: relative;
  z-index: 1;
  min-height: 430px;
  overflow: hidden;
}

.odz-table::after {
  content: "斗地主";
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: rgba(199, 226, 201, 0.026);
  font-family: var(--font-display);
  font-size: 170px;
  letter-spacing: 0.12em;
  white-space: nowrap;
  pointer-events: none;
}

.table-top {
  position: absolute;
  top: 15px;
  left: 50%;
  z-index: 3;
  display: flex;
  align-items: flex-start;
  gap: 22px;
  transform: translateX(-50%);
}

.bottom-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
}

.zone-label {
  color: rgba(205, 229, 209, 0.42);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.16em;
}

.bottom-cards {
  display: flex;
  gap: 5px;
}

.pot-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin-top: 16px;
  padding: 0 10px;
  border: 1px solid rgba(var(--gold-rgb), 0.28);
  border-radius: 999px;
  background: rgba(9, 20, 14, 0.34);
  color: #ddc38d;
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

.pot-badge i {
  color: rgba(221, 195, 141, 0.5);
  font-style: normal;
}

.pot-badge strong {
  font-size: calc((13px) * var(--text-scale, 1));
  font-weight: 500;
}

.pot-badge.muted {
  border-color: rgba(196, 220, 200, 0.13);
  color: rgba(196, 220, 200, 0.45);
}

.seat {
  position: absolute;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 152px;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 13px;
  transition: 0.25s;
}

.seat-left {
  top: 94px;
  left: 17px;
}

.seat-right {
  top: 94px;
  right: 17px;
  flex-direction: row-reverse;
  text-align: right;
}

.seat.active {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(9, 29, 19, 0.56);
  box-shadow: 0 0 26px rgba(82, 189, 142, 0.09);
}

.seat-avatar {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 47px;
  height: 47px;
  border: 1px solid rgba(222, 241, 226, 0.2);
  border-radius: 50%;
  background:
    radial-gradient(circle at 33% 26%, rgba(255, 255, 255, 0.16), transparent 45%),
    linear-gradient(145deg, #34584a, #1a3327);
  color: #d5eadc;
  font-family: var(--font-display);
  font-size: calc((19px) * var(--text-scale, 1));
  box-shadow: 0 5px 13px rgba(0, 0, 0, 0.26);
}

.seat-avatar.p1 {
  background:
    radial-gradient(circle at 33% 26%, rgba(255, 255, 255, 0.14), transparent 45%),
    linear-gradient(145deg, #4a5140, #252c21);
  color: #dcd3b8;
}

.seat-avatar.p2 {
  background:
    radial-gradient(circle at 33% 26%, rgba(255, 255, 255, 0.14), transparent 45%),
    linear-gradient(145deg, #4a3c34, #2a211d);
  color: #e1cbb6;
}

.seat-avatar.landlord {
  border-color: rgba(var(--gold-rgb), 0.52);
  box-shadow: 0 0 0 2px rgba(var(--gold-rgb), 0.13), 0 5px 13px rgba(0, 0, 0, 0.26);
}

.crown {
  position: absolute;
  right: -5px;
  bottom: -4px;
  display: grid;
  place-items: center;
  width: 17px;
  height: 17px;
  border: 1px solid #806738;
  border-radius: 50%;
  background: linear-gradient(145deg, #ebd096, #b9955a);
  color: #261b08;
  font-family: var(--font-sans);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
  font-weight: 600;
}

.seat-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.seat-name {
  overflow: hidden;
  color: #dceade;
  font-size: calc((11px) * var(--text-scale, 1));
  white-space: nowrap;
  text-overflow: ellipsis;
}

.seat-name em {
  margin-left: 3px;
  padding: 1px 4px;
  border-radius: 3px;
  background: rgba(var(--gold-rgb), 0.13);
  color: #d9c28e;
  font-size: calc((7px) * var(--text-scale, 1));
  font-style: normal;
}

.seat-count {
  color: rgba(195, 220, 200, 0.48);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.05em;
}

.seat-cards {
  display: flex;
  align-items: center;
  margin-top: 3px;
  padding-left: 1px;
}

.seat-cards i {
  width: 8px;
  height: 12px;
  margin-left: -3px;
  border: 1px solid rgba(240, 219, 178, 0.35);
  border-radius: 1px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.16), transparent 45%),
    linear-gradient(155deg, #345263, #1d303c);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
}

.seat-cards i:first-child {
  margin-left: 0;
}

.seat-bubble {
  position: absolute;
  top: 53px;
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 8px;
  border: 1px solid rgba(216, 237, 219, 0.14);
  border-radius: 999px;
  background: rgba(7, 18, 12, 0.72);
  color: #bcd5c2;
  font-size: calc((9px) * var(--text-scale, 1));
  white-space: nowrap;
  backdrop-filter: blur(6px);
}

.bid-tag {
  position: absolute;
  right: 3px;
  bottom: -7px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(var(--gold-rgb), 0.12);
  color: #cfb982;
  font-size: calc((7px) * var(--text-scale, 1));
}

.table-center {
  position: absolute;
  top: 48%;
  left: 50%;
  z-index: 2;
  display: flex;
  justify-content: center;
  width: min(73%, 620px);
  transform: translate(-50%, -50%);
}

.bidding-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(360px, 100%);
  padding: 20px 22px;
  border: 1px solid rgba(216, 237, 219, 0.12);
  border-radius: 15px;
  background: rgba(8, 24, 16, 0.62);
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.22);
  backdrop-filter: blur(9px);
  text-align: center;
}

.bidding-panel .eyebrow {
  color: #d9bd84;
  font-size: calc((8px) * var(--text-scale, 1));
}

.bidding-panel h3 {
  margin-top: 7px;
  color: #f0ead9;
  font-size: calc((23px) * var(--text-scale, 1));
  font-weight: 500;
}

.bidding-panel p {
  margin-top: 4px;
  color: rgba(196, 220, 201, 0.55);
  font-size: calc((10px) * var(--text-scale, 1));
}

.bid-actions {
  display: flex;
  gap: 7px;
  margin-top: 15px;
}

.bid-pass,
.bid-score {
  height: 34px;
  padding: 0 14px;
  border: 1px solid rgba(var(--gold-rgb), 0.42);
  border-radius: 7px;
  background: rgba(var(--gold-rgb), 0.1);
  color: #ecd6a7;
  font-size: calc((10px) * var(--text-scale, 1));
  cursor: pointer;
  transition: 0.2s;
}

.bid-score {
  font-weight: 500;
}

.bid-pass {
  border-color: rgba(var(--line-rgb), 0.17);
  background: rgba(7, 20, 13, 0.12);
  color: rgba(226, 239, 229, 0.7);
}

.bid-pass:hover,
.bid-score:hover:not(:disabled) {
  border-color: rgba(var(--gold-rgb), 0.72);
  background: rgba(var(--gold-rgb), 0.2);
  color: #fff1d2;
}

.bid-score:disabled {
  opacity: 0.25;
  cursor: not-allowed;
}

.waiting-line {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-top: 14px;
  color: rgba(196, 220, 201, 0.5);
  font-size: calc((10px) * var(--text-scale, 1));
}

.table-play {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.play-caption {
  color: rgba(217, 235, 219, 0.55);
  font-size: calc((10px) * var(--text-scale, 1));
}

.play-caption strong {
  margin-left: 3px;
  color: #e8d3a2;
  font-weight: 500;
}

.played-cards {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

.played-cards :deep(.playing-card) {
  margin-left: -8px;
  box-shadow: 0 5px 12px rgba(0, 0, 0, 0.34);
}

.played-cards :deep(.playing-card:first-child) {
  margin-left: 0;
}

.new-trick {
  color: rgba(217, 235, 219, 0.42);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.2em;
}

.new-trick-name {
  color: #e6efe5;
  font-family: var(--font-display);
  font-size: calc((25px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.06em;
}

.new-trick-hint {
  color: rgba(217, 235, 219, 0.3);
  font-size: calc((9px) * var(--text-scale, 1));
}

.table-thinking {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: rgba(188, 216, 196, 0.5);
  font-size: calc((9px) * var(--text-scale, 1));
}

.you-strip {
  position: absolute;
  bottom: 15px;
  left: 18px;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 12px 7px 7px;
  border: 1px solid transparent;
  border-radius: 10px;
  transition: 0.25s;
}

.you-strip.active {
  border-color: rgba(var(--accent-rgb), 0.26);
  background: rgba(8, 27, 17, 0.54);
}

.you-avatar {
  display: grid;
  place-items: center;
  width: 33px;
  height: 33px;
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: 50%;
  background: radial-gradient(circle at 33% 26%, rgba(255, 255, 255, 0.16), transparent 45%), #1d4131;
  color: #bde7cd;
  font-family: var(--font-display);
  font-size: calc((13px) * var(--text-scale, 1));
}

.you-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.you-info span {
  color: #dceadd;
  font-size: calc((10px) * var(--text-scale, 1));
}

.you-info em {
  color: rgba(196, 220, 201, 0.42);
  font-size: calc((8px) * var(--text-scale, 1));
  font-style: normal;
}

.table-notice {
  position: absolute;
  top: 92px;
  left: 50%;
  z-index: 10;
  transform: translateX(-50%);
  padding: 7px 14px;
  border: 1px solid rgba(var(--gold-rgb), 0.25);
  border-radius: 999px;
  background: rgba(7, 20, 13, 0.82);
  color: #e1cfaa;
  font-size: calc((10px) * var(--text-scale, 1));
  white-space: nowrap;
  backdrop-filter: blur(8px);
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

.hand-area {
  position: relative;
  z-index: 1;
  padding: 17px 14px 14px;
}

.counter-float {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 8;
  width: min(340px, 45%);
  padding: 6px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.18);
  border-radius: 10px;
  background: rgba(6, 18, 12, 0.62);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.22);
  backdrop-filter: blur(8px);
}

.counter-float.collapsed {
  width: auto;
  padding: 4px 7px;
}

.counter-reopen {
  border: 0;
  background: transparent;
  color: var(--gold);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  cursor: pointer;
}

.counter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.counter-head button {
  border: 0;
  background: transparent;
  color: var(--faint);
  font-size: inherit;
  cursor: pointer;
}

.counter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 4px;
  margin-top: 4px;
}

.counter-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-width: 24px;
  padding: 1px 4px;
  border: 1px solid rgba(var(--line-rgb), 0.08);
  border-radius: 4px;
  color: var(--text-soft);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  justify-content: center;
}

.counter-chip b {
  color: var(--gold);
  font-weight: 600;
}

.counter-chip.empty {
  opacity: 0.35;
}

.hand-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 5px 10px;
}

.hand-title {
  display: flex;
  align-items: baseline;
  gap: 6px;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
}

.hand-title .eyebrow {
  margin-right: 4px;
  font-size: calc((8px) * var(--text-scale, 1));
}

.hand-title strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((19px) * var(--text-scale, 1));
  font-weight: 400;
}

.selected-status {
  overflow: hidden;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
  white-space: nowrap;
  text-overflow: ellipsis;
}

.selected-status.invalid {
  color: #d78c80;
}

.hand-cards {
  --card-w: clamp(48px, 5vw, 70px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  min-height: calc(var(--card-w) * 1.4 + 22px);
  padding-top: 20px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.hand-cards::-webkit-scrollbar {
  display: none;
}

.hand-cards :deep(.playing-card) {
  margin-left: calc(var(--card-w) * -0.42);
  box-shadow: 0 5px 11px rgba(0, 0, 0, 0.3);
}

.hand-cards :deep(.playing-card:first-child) {
  margin-left: 0;
}

.hand-cards :deep(.playing-card.selected) {
  z-index: 10;
}

.hand-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 5px 1px;
}

.hand-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.main-actions {
  display: flex;
  gap: 8px;
}

.pass-btn {
  min-width: 78px;
}

.play-btn {
  min-width: 102px;
}

.play-count {
  display: grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(8, 32, 24, 0.16);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

.role-line {
  display: flex;
  gap: 6px;
  margin-top: 11px;
  padding-top: 10px;
  border-top: 1px dashed rgba(var(--line-rgb), 0.07);
}

.role-chip {
  padding: 3px 8px;
  border-radius: 4px;
  font-size: calc((8px) * var(--text-scale, 1));
}

.role-chip.landlord {
  border: 1px solid rgba(var(--gold-rgb), 0.2);
  background: rgba(var(--gold-rgb), 0.07);
  color: #cfb982;
}

.role-chip.farmer {
  border: 1px solid rgba(var(--accent-rgb), 0.17);
  background: rgba(var(--accent-rgb), 0.05);
  color: #9bc9ae;
}

.role-chip.muted {
  opacity: 0.45;
}

.history-card {
  min-height: 150px;
}

.ddz-history {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ddz-history li {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 0;
  border-bottom: 1px dashed rgba(var(--line-rgb), 0.05);
  font-size: calc((9px) * var(--text-scale, 1));
}

.history-player {
  flex: 0 0 auto;
  width: 42px;
  overflow: hidden;
  color: var(--muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.history-player.me {
  color: var(--jade);
}

.history-combo {
  flex: 0 0 auto;
  color: var(--text-soft);
}

.history-pass {
  color: var(--faint);
}

.history-cards {
  overflow: hidden;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tip-card p {
  margin-bottom: 9px;
  color: var(--faint);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.7;
}

.tip-card p:last-child {
  margin-bottom: 0;
}

@media (max-width: 680px) {
  .odz-main {
    padding: 10px;
  }

  .odz-table {
    min-height: 390px;
  }

  .seat {
    top: 92px;
    width: 105px;
    padding: 5px;
  }

  .seat-left {
    left: 6px;
  }

  .seat-right {
    right: 6px;
  }

  .seat-avatar {
    width: 38px;
    height: 38px;
    font-size: calc((15px) * var(--text-scale, 1));
  }

  .seat-name {
    font-size: calc((9px) * var(--text-scale, 1));
  }

  .seat-count {
    font-size: calc((7px) * var(--text-scale, 1));
  }

  .seat-bubble {
    top: 45px;
    font-size: calc((8px) * var(--text-scale, 1));
  }

  .table-center {
    width: 58%;
  }

  .bidding-panel {
    padding: 14px 12px;
  }

  .bidding-panel h3 {
    font-size: calc((18px) * var(--text-scale, 1));
  }

  .bid-actions {
    gap: 4px;
  }

  .bid-pass,
  .bid-score {
    height: 30px;
    padding: 0 8px;
    font-size: calc((9px) * var(--text-scale, 1));
  }

  .hand-cards {
    --card-w: clamp(40px, 11vw, 56px);
  }

  .online-setup {
    margin: 30px auto;
    padding: 32px 22px;
  }

  .online-setup h2 {
    font-size: calc((24px) * var(--text-scale, 1));
  }

  .setup-actions {
    flex-direction: column;
    width: 100%;
  }

  .setup-actions .btn {
    width: 100%;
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

  .odz-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 4px 6px;
  }

  .odz-table {
    flex: 1;
    min-height: 0;
  }

  .odz-felt {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .bottom-zone {
    display: none;
  }

  .pot-badge {
    display: none;
  }

  .bidding-panel {
    padding: 8px 12px;
    gap: 3px;
  }

  .bidding-panel h3 {
    margin: 2px 0;
    font-size: calc((16px) * var(--text-scale, 1));
  }

  .hand-area {
    flex: 0 0 auto;
    padding: 4px 10px 6px;
  }

  .hand-head {
    display: none;
  }

  .hand-cards {
    --card-w: clamp(27px, 4.3vw, 40px);
    justify-content: flex-start;
    min-height: calc(var(--card-w) * 1.4 + 10px);
    padding-top: 7px;
  }

  .hand-cards :deep(.playing-card) {
    --card-w: clamp(27px, 4.3vw, 40px);
  }

  .hand-actions {
    margin-top: 3px;
    padding-top: 3px;
  }

  .counter-float {
    top: 6px;
    right: 8px;
    width: 300px;
    padding: 4px 6px;
  }

  .counter-chips {
    gap: 2px 3px;
  }

  .play-layout {
    padding-bottom: 0;
  }
}
.ddz-spectator-badge {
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
