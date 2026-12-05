<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import BaseModal from '../components/BaseModal.vue'
import LandscapeGate from '../components/LandscapeGate.vue'
import PlayingCard from '../components/PlayingCard.vue'
import DouDizhuOnlineView from './DouDizhuOnlineView.vue'
import {
  AI_LEVELS,
  AI_NAMES,
  beats,
  cardLabel,
  choosePlay,
  classify,
  createGame,
  decideBid,
  decideDouble,
  describeCombo,
  getMultiplier,
  getPlayableOptions,
  passTurn,
  placeBid,
  placeDouble,
  playCards,
  RANK_LABELS,
} from '../games/doudizhu'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const match = ref(createGame(Math.random, { doubling: true }))
const difficulty = ref('normal')
const showCounter = ref(true)
const online = ref(false)
const mobileConfigOpen = ref(false)
const selectedIds = ref([])
const thinking = ref(false)
const notice = ref('')
const seatMessages = reactive({ 0: '', 1: '', 2: '' })
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)
const auto = ref(false)
const hintOptions = ref([])
const hintIndex = ref(0)

let aiTimer = null
let resultTimer = null
let noticeTimer = null
let autoTimer = null
let disposed = false

const phase = computed(() => match.value.phase)
const hand = computed(() => match.value.hands[0] ?? [])
const selectedCards = computed(() => hand.value.filter((card) => selectedIds.value.includes(card.id)))
const selectedCombo = computed(() => classify(selectedCards.value))
const previousCombo = computed(() => match.value.lastPlay?.combo ?? null)
const myTurn = computed(
  () => phase.value === 'playing' && match.value.current === 0 && !thinking.value && !match.value.winner,
)
const canPass = computed(
  () => myTurn.value && Boolean(match.value.lastPlay) && match.value.lastPlay.player !== 0,
)
const canPlay = computed(
  () => myTurn.value && Boolean(selectedCombo.value) && beats(selectedCombo.value, previousCombo.value),
)
const multiplier = computed(() => getMultiplier(match.value))
const landlordRevealed = computed(() => match.value.landlord !== null)
const currentName = computed(() => AI_NAMES[match.value.current] ?? '')
const lastPlay = computed(() => match.value.lastPlay)

const selectedStatus = computed(() => {
  if (!selectedCards.value.length) return '选择手牌后点击出牌'
  if (!selectedCombo.value) return `已选 ${selectedCards.value.length} 张 · 牌型不合法`
  if (previousCombo.value && !beats(selectedCombo.value, previousCombo.value)) {
    return `已选 ${selectedCards.value.length} 张 · ${selectedCombo.value.label}，压不过`
  }
  return `已选 ${selectedCards.value.length} 张 · ${describeCombo(selectedCombo.value)}`
})

const myRole = computed(() => {
  if (match.value.landlord === null) return '待定'
  return match.value.landlord === 0 ? '地主' : '农民'
})

const historyEntries = computed(() =>
  match.value.history
    .filter((entry) => entry.type === 'play' || entry.type === 'pass')
    .slice(-8)
    .reverse(),
)

const resultLines = computed(() => {
  if (!result.value.show) return []
  const lines = [
    { label: '你的身份', value: myRole.value },
    { label: '底分', value: `${match.value.baseScore} 分` },
    { label: '倍数', value: `× ${multiplier.value}` },
    { label: '获胜方', value: match.value.winnerSide === 'landlord' ? '地主' : '农民' },
  ]
  if (match.value.spring) {
    lines.push({ label: '春天', value: match.value.spring === 'spring' ? '春天 ×2' : '反春 ×2' })
  }
  return lines
})

const difficultyLabel = computed(
  () => AI_LEVELS.find((level) => level.id === difficulty.value)?.label ?? '进阶',
)

const counterItems = computed(() => {
  const totals = {}
  for (let rank = 3; rank <= 15; rank += 1) totals[rank] = 4
  totals[16] = 1
  totals[17] = 1
  const seen = new Set([
    ...hand.value.map((card) => card.id),
    ...match.value.bottom.map((card) => card.id),
    ...match.value.history
      .filter((entry) => entry.type === 'play')
      .flatMap((entry) => entry.cards.map((card) => card.id)),
  ])
  return Object.keys(totals)
    .map(Number)
    .sort((a, b) => b - a)
    .map((rank) => ({
      rank,
      label: rank === 16 ? '小王' : rank === 17 ? '大王' : RANK_LABELS[rank],
      count: Math.max(0, totals[rank] - [...seen].filter((id) => id.startsWith(`${rank}-`) || id === `joker-${rank === 16 ? 'small' : 'big'}`).length),
    }))
})

function playerName(index) {
  return AI_NAMES[index] ?? `玩家${index + 1}`
}

function bidLabel(index) {
  const bid = match.value.bids[index]
  if (bid === null || bid === undefined) return ''
  return bid === 0 ? '不叫' : `叫${bid}分`
}

function clearMessages() {
  seatMessages[0] = ''
  seatMessages[1] = ''
  seatMessages[2] = ''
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
  thinking.value = false
}

function showNotice(message, duration = 1800) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, duration)
}

function newDeal(record = false) {
  clearTimers()
  match.value = createGame(Math.random, { doubling: true })
  selectedIds.value = []
  hintOptions.value = []
  hintIndex.value = 0
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  notice.value = ''
  clearMessages()
  if (record) recordPlay('doudizhu')
  scheduleAI(500)
}

function startGame() {
  newDeal(true)
}

function scheduleAI(delay = 620) {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
  if (disposed) return
  const state = match.value
  if (state.phase === 'bidding' && state.bidTurn !== 0) {
    thinking.value = true
    aiTimer = setTimeout(() => aiBid(state), delay)
  } else if (state.phase === 'doubling' && state.doubleTurn !== 0) {
    thinking.value = true
    aiTimer = setTimeout(() => aiDouble(state), delay)
  } else if (state.phase === 'playing' && state.current !== 0 && !state.winner) {
    thinking.value = true
    aiTimer = setTimeout(() => aiPlay(state), delay)
  } else {
    thinking.value = false
  }
}

function aiBid(state) {
  if (disposed || match.value !== state || state.phase !== 'bidding' || state.bidTurn === 0) return
  thinking.value = false
  const player = state.bidTurn
  const value = decideBid(state.hands[player], state.highestBid, difficulty.value)
  const outcome = placeBid(state, player, value)
  if (!outcome.ok) {
    scheduleAI()
    return
  }
  seatMessages[player] = value === 0 ? '不叫' : `叫${value}分`
  sfx('deal')
  handleBidOutcome(outcome)
}

function humanBid(value) {
  if (phase.value !== 'bidding' || match.value.bidTurn !== 0 || thinking.value) return
  const state = match.value
  const outcome = placeBid(state, 0, value)
  if (!outcome.ok) {
    showNotice(outcome.reason)
    sfx('error')
    return
  }
  seatMessages[0] = value === 0 ? '不叫' : `叫${value}分`
  sfx('deal')
  handleBidOutcome(outcome)
}

function handleBidOutcome(outcome) {
  if (!outcome.ok) return
  if (outcome.status === 'all-pass') {
    showNotice('三家都不叫，重新发牌…', 1500)
    thinking.value = false
    seatMessages[0] = '不叫'
    aiTimer = setTimeout(() => {
      if (!disposed) newDeal(false)
    }, 1500)
    return
  }
  if (outcome.status === 'landlord') {
    const state = match.value
    const landlord = state.landlord
    clearMessages()
    showNotice(
      landlord === 0
        ? `你成为地主 · 底分 ${state.baseScore} 分 · 请选择是否加倍`
        : `${playerName(landlord)} 成为地主 · 底分 ${state.baseScore} 分`,
      2200,
    )
    sfx('win')
    scheduleAI(650)
    return
  }
  scheduleAI(650)
}

function aiDouble(state) {
  if (disposed || match.value !== state || state.phase !== 'doubling' || state.doubleTurn === 0) return
  thinking.value = false
  const player = state.doubleTurn
  const value = decideDouble(state.hands[player], difficulty.value)
  const outcome = placeDouble(state, player, value)
  if (!outcome.ok) {
    scheduleAI()
    return
  }
  seatMessages[player] = value ? '加倍' : '不加倍'
  sfx(value ? 'win' : 'tick')
  scheduleAI(650)
}

function humanDouble(value) {
  if (phase.value !== 'doubling' || match.value.doubleTurn !== 0 || thinking.value) return
  const state = match.value
  const outcome = placeDouble(state, 0, value)
  if (!outcome.ok) {
    showNotice(outcome.reason)
    sfx('error')
    return
  }
  seatMessages[0] = value ? '加倍' : '不加倍'
  sfx(value ? 'win' : 'tick')
  scheduleAI(650)
}

function aiPlay(state) {
  if (disposed || match.value !== state || state.phase !== 'playing' || state.current === 0) return
  thinking.value = false
  const player = state.current
  let cards = choosePlay(state, player, difficulty.value)
  if (!cards) {
    if (state.lastPlay) {
      const outcome = passTurn(state, player)
      if (outcome.ok) {
        seatMessages[player] = '不要'
        sfx('tick')
      }
    } else {
      cards = [state.hands[player][state.hands[player].length - 1]]
    }
  }

  if (cards) {
    const wasLeading = !state.lastPlay
    const outcome = playCards(state, player, cards)
    if (!outcome.ok) {
      seatMessages[player] = '不要'
      if (state.lastPlay) passTurn(state, player)
      sfx('error')
    } else {
      if (wasLeading) clearMessages()
      seatMessages[player] = outcome.combo.type === 'bomb' || outcome.combo.type === 'rocket' ? '炸弹！' : outcome.combo.label
      sfx(outcome.combo.type === 'bomb' || outcome.combo.type === 'rocket' ? 'capture' : 'deal')
      if (outcome.finished) {
        finishGame()
        return
      }
    }
  }

  if (state.phase === 'playing') scheduleAI()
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

function humanPlay() {
  if (!myTurn.value) return
  const state = match.value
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

  const wasLeading = !state.lastPlay
  const outcome = playCards(state, 0, selectedCards.value)
  if (!outcome.ok) {
    showNotice(outcome.reason)
    sfx('error')
    return
  }
  if (wasLeading) clearMessages()
  selectedIds.value = []
  hintOptions.value = []
  seatMessages[0] = outcome.combo.type === 'bomb' || outcome.combo.type === 'rocket' ? '炸弹！' : outcome.combo.label
  sfx(outcome.combo.type === 'bomb' || outcome.combo.type === 'rocket' ? 'capture' : 'deal')

  if (outcome.finished) {
    finishGame()
    return
  }
  scheduleAI()
}

function humanPass() {
  if (!canPass.value) return
  const outcome = passTurn(match.value, 0)
  if (!outcome.ok) {
    showNotice(outcome.reason)
    sfx('error')
    return
  }
  selectedIds.value = []
  hintOptions.value = []
  seatMessages[0] = '不要'
  sfx('tick')
  scheduleAI()
}

function hint() {
  if (!myTurn.value) return
  const state = match.value
  const options = getPlayableOptions(state.hands[0], previousCombo.value)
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
  showNotice(auto.value ? '已开启托管，轮到你时自动出牌' : '已取消托管', 1300)
  if (auto.value) scheduleAuto(200)
  else if (autoTimer) {
    clearTimeout(autoTimer)
    autoTimer = null
  }
}

function scheduleAuto(delay = 450) {
  if (autoTimer) clearTimeout(autoTimer)
  autoTimer = null
  if (!auto.value || disposed || !match.value) return
  const state = match.value
  if (state.phase === 'bidding' && state.bidTurn === 0 && !thinking.value) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || disposed || match.value !== state || state.bidTurn !== 0) return
      humanBid(decideBid(state.hands[0], state.highestBid, difficulty.value))
    }, delay)
  } else if (state.phase === 'doubling' && state.doubleTurn === 0 && !thinking.value) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || disposed || match.value !== state || state.doubleTurn !== 0) return
      humanDouble(decideDouble(state.hands[0], difficulty.value))
    }, delay)
  } else if (state.phase === 'playing' && state.current === 0 && !state.winner && !thinking.value) {
    autoTimer = setTimeout(() => {
      autoTimer = null
      if (!auto.value || disposed || match.value !== state || state.current !== 0 || !myTurn.value) return
      let cards = choosePlay(state, 0, difficulty.value)
      if (!cards) {
        if (state.lastPlay) {
          humanPass()
          return
        }
        cards = [state.hands[0][state.hands[0].length - 1]]
      }
      selectedIds.value = cards.map((card) => card.id)
      humanPlay()
    }, delay)
  }
}

watch(
  [
    auto,
    () => phase.value,
    () => match.value.bidTurn,
    () => match.value.doubleTurn,
    () => match.value.current,
    () => match.value.winner,
  ],
  () => scheduleAuto(),
)

function finishGame() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  const state = match.value
  const humanWon =
    (state.landlord === 0 && state.winnerSide === 'landlord') ||
    (state.landlord !== 0 && state.winnerSide === 'farmers')
  const role = state.landlord === 0 ? '地主' : '农民'
  const winner = state.winnerSide === 'landlord' ? '地主' : '农民'

  recordResult('doudizhu', humanWon ? 'win' : 'loss')
  sfx(humanWon ? 'win' : 'lose')
  thinking.value = false

  result.value = {
    show: false,
    tone: humanWon ? 'win' : 'loss',
    title: humanWon ? `${role}获胜，你赢了` : `${winner}获胜，这局惜败`,
    subtitle: humanWon
      ? `${playerName(state.winner)} 先出完手牌，${winner}拿下本局。`
      : `${playerName(state.winner)} 先出完手牌，换个出牌顺序再来。`,
  }

  resultTimer = setTimeout(() => {
    result.value.show = true
  }, 620)
}

function cardSummary(cards) {
  return cards.map((card) => cardLabel(card)).join(' ')
}

onMounted(() => {
  newDeal(true)
})

onBeforeUnmount(() => {
  disposed = true
  clearTimers()
})
</script>

<template>
  <DouDizhuOnlineView v-if="online" :game="props.game" @exit="online = false" />
  <GameShell v-else :game="props.game" class="compact-landscape" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" :class="{ 'auto-on': auto }" type="button" @click="toggleAuto">
        {{ auto ? '取消托管' : '托管' }}
      </button>
      <button class="btn btn-sm" type="button" @click="online = true">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <circle cx="9" cy="9" r="6.2" stroke="currentColor" stroke-width="1.2" />
          <path d="M2.8 9h12.4M9 2.8c1.8 1.8 2.7 3.9 2.7 6.2S10.8 13.4 9 15.2C7.2 13.4 6.3 11.3 6.3 9S7.2 4.6 9 2.8Z" stroke="currentColor" stroke-width="1.1" />
        </svg>
        三人联机
      </button>
      <button class="btn btn-sm" type="button" @click="startGame">
        <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M14.5 6A6 6 0 1 0 15 10M14.5 3v3.2h-3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        重新开局
      </button>
    </template>

    <div class="play-layout">
      <section class="play-main ddz-main">
        <div class="ddz-felt">
        <div class="ddz-table" :class="{ 'is-bidding': phase === 'bidding' }">
          <div class="table-vignette"></div>

          <div class="table-top">
            <div class="bottom-zone">
              <span class="zone-label">底牌 · BOTTOM</span>
              <div class="bottom-cards">
                <PlayingCard
                  v-for="card in match.bottom"
                  :key="card.id"
                  :card="card"
                  :face-down="!landlordRevealed"
                  mini
                />
              </div>
            </div>
            <div v-if="landlordRevealed" class="pot-badge">
              <span>底分 {{ match.baseScore }}</span>
              <i>×</i>
              <strong>{{ multiplier }}</strong>
            </div>
            <div v-else class="pot-badge muted">
              <span>叫分中</span>
            </div>
          </div>

          <div class="seat seat-left" :class="{ active: phase === 'playing' && match.current === 2 && !match.winner }">
            <div class="seat-avatar" :class="['p2', { landlord: match.landlord === 2 }]">
              <span>周</span>
              <i v-if="match.landlord === 2" class="crown">地</i>
            </div>
            <div class="seat-info">
              <span class="seat-name">{{ AI_NAMES[2] }} <em v-if="match.landlord === 2">地主</em></span>
              <span class="seat-count">剩 {{ match.hands[2].length }} 张</span>
              <span class="seat-cards" aria-hidden="true">
                <i v-for="n in match.hands[2].length" :key="n"></i>
              </span>
            </div>
            <span v-if="seatMessages[2]" class="seat-bubble">{{ seatMessages[2] }}</span>
            <span v-if="phase === 'bidding' && bidLabel(2)" class="bid-tag">{{ bidLabel(2) }}</span>
          </div>

          <div class="seat seat-right" :class="{ active: phase === 'playing' && match.current === 1 && !match.winner }">
            <div class="seat-avatar" :class="['p1', { landlord: match.landlord === 1 }]">
              <span>岚</span>
              <i v-if="match.landlord === 1" class="crown">地</i>
            </div>
            <div class="seat-info">
              <span class="seat-name">{{ AI_NAMES[1] }} <em v-if="match.landlord === 1">地主</em></span>
              <span class="seat-count">剩 {{ match.hands[1].length }} 张</span>
              <span class="seat-cards" aria-hidden="true">
                <i v-for="n in match.hands[1].length" :key="n"></i>
              </span>
            </div>
            <span v-if="seatMessages[1]" class="seat-bubble">{{ seatMessages[1] }}</span>
            <span v-if="phase === 'bidding' && bidLabel(1)" class="bid-tag">{{ bidLabel(1) }}</span>
          </div>

          <div class="table-center">
            <div v-if="phase === 'bidding'" class="bidding-panel">
              <span class="eyebrow">BIDDING</span>
              <h3>{{ match.bidTurn === 0 ? '轮到你叫地主' : `${playerName(match.bidTurn)} 正在考虑` }}</h3>
              <p>当前最高：{{ match.highestBid ? `${match.highestBid} 分` : '无人叫分' }}</p>
              <div v-if="match.bidTurn === 0" class="bid-actions">
                <button type="button" class="bid-pass" @click="humanBid(0)">不叫</button>
                <button
                  v-for="value in 3"
                  :key="value"
                  type="button"
                  class="bid-score"
                  :disabled="value <= match.highestBid"
                  @click="humanBid(value)"
                >
                  {{ value }} 分
                </button>
              </div>
              <div v-else class="thinking-line">
                <span class="thinking"><i></i><i></i><i></i></span>
                <span>正在掂量手里的牌</span>
              </div>
            </div>

            <div v-else-if="phase === 'doubling'" class="bidding-panel doubling-panel">
              <span class="eyebrow">DOUBLE</span>
              <h3>{{ match.doubleTurn === 0 ? '是否加倍' : `${playerName(match.doubleTurn)} 正在考虑加倍` }}</h3>
              <p>当前倍数 ×{{ multiplier }} · 加倍后本局倍数翻倍</p>
              <div v-if="match.doubleTurn === 0" class="bid-actions">
                <button type="button" class="bid-pass" @click="humanDouble(false)">不加倍</button>
                <button type="button" class="bid-score" @click="humanDouble(true)">加倍</button>
              </div>
              <div v-else class="thinking-line">
                <span class="thinking"><i></i><i></i><i></i></span>
                <span>等待其他玩家选择</span>
              </div>
            </div>

            <div v-else class="table-play">
              <template v-if="lastPlay">
                <span class="play-caption">
                  {{ lastPlay.player === 0 ? '你' : playerName(lastPlay.player) }} 出了
                  <strong>{{ lastPlay.combo.label }}</strong>
                </span>
                <div class="played-cards">
                  <PlayingCard v-for="card in lastPlay.cards" :key="card.id" :card="card" mini />
                </div>
              </template>
              <template v-else>
                <span class="new-trick">新一轮</span>
                <strong class="new-trick-name">
                  {{ match.current === 0 ? '你先出牌' : `${playerName(match.current)} 先出` }}
                </strong>
                <span class="new-trick-hint">上一轮的牌已经收走</span>
              </template>
              <span v-if="thinking" class="table-thinking"><i class="status-dot thinking"></i>{{ currentName }} 正在想牌</span>
            </div>
          </div>

          <div class="you-strip" :class="{ active: myTurn }">
            <span class="you-avatar">你</span>
            <div class="you-info">
              <span>{{ myRole }} · {{ hand.length }} 张</span>
              <em v-if="myTurn">轮到你出牌</em>
              <em v-else-if="phase === 'bidding'">等待叫分</em>
              <em v-else-if="phase === 'doubling'">等待加倍</em>
              <em v-else>{{ match.winner ? '对局结束' : `${currentName} 行动中` }}</em>
            </div>
          </div>

          <Transition name="fade">
            <div v-if="notice" class="table-notice">{{ notice }}</div>
          </Transition>
        </div>

        <div v-if="showCounter" class="counter-strip">
          <div class="counter-head">
            <span>记牌器</span>
            <button type="button" @click="showCounter = false">隐藏</button>
          </div>
          <div class="counter-chips">
            <span v-for="item in counterItems" :key="item.rank" class="counter-chip" :class="{ empty: item.count === 0 }">
              {{ item.label }}<b>{{ item.count }}</b>
            </span>
          </div>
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

          <div class="hand-actions">
            <button class="btn btn-sm hand-hint" type="button" :disabled="!myTurn" @click="hint">
              <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M9 2.5a4.2 4.2 0 0 1 2.5 7.6c-.6.5-.9 1.1-.9 1.9H7.4c0-.8-.3-1.4-.9-1.9A4.2 4.2 0 0 1 9 2.5ZM7.5 14.2h3M8 16h2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
              </svg>
              提示
            </button>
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
          <div class="side-card-title"><span>本局</span><span>TABLE</span></div>
          <div class="side-row"><span class="label">你的身份</span><span class="value">{{ myRole }}</span></div>
          <div class="side-row"><span class="label">叫分</span><span class="value">{{ match.baseScore ? `${match.baseScore} 分` : '—' }}</span></div>
          <div class="side-row"><span class="label">倍数</span><span class="value">× {{ multiplier }}</span></div>
          <div class="side-row"><span class="label">剩余手牌</span><span class="value">{{ hand.length }} 张</span></div>
          <div class="role-line">
            <span class="role-chip landlord" :class="{ muted: match.landlord === null }">地主 {{ match.landlord === null ? '待定' : playerName(match.landlord) }}</span>
            <span class="role-chip farmer" :class="{ muted: match.landlord === null }">农民 × 2</span>
          </div>
          <div class="side-ai">
            <span class="field-label">AI 难度</span>
            <div class="level-row">
              <button
                v-for="level in AI_LEVELS"
                :key="level.id"
                type="button"
                :class="{ active: difficulty === level.id }"
                :title="level.desc"
                @click="difficulty = level.id"
              >
                {{ level.label }}
              </button>
            </div>
          </div>
          <button class="counter-toggle" type="button" :class="{ active: showCounter }" @click="showCounter = !showCounter">
            {{ showCounter ? '隐藏记牌器' : '显示记牌器' }}
          </button>
        </div>

        <div class="side-card history-card">
          <div class="side-card-title"><span>出牌记录</span><span>{{ match.turnCount }} TURNS</span></div>
          <div v-if="!historyEntries.length" class="empty-note">牌局还没开始。<br />叫个地主吧。</div>
          <ol v-else class="ddz-history">
            <li v-for="(entry, index) in historyEntries" :key="`${entry.type}-${match.turnCount}-${index}`">
              <span class="history-player" :class="{ me: entry.player === 0 }">{{ entry.player === 0 ? '你' : AI_NAMES[entry.player] }}</span>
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
          <div class="side-card-title"><span>牌桌提示</span><span>TIPS</span></div>
          <p>农民是一队：队友出牌时，通常让队友继续领牌；只有在能一把走完时才抢回牌权。</p>
          <p>炸弹会让本局倍数翻倍，留着关键时候再用。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="resultLines"
      @restart="startGame"
      @home="$emit('back')"
    />
  </GameShell>

  <div v-if="!online" class="mobile-game-config">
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
    <button type="button" aria-label="斗地主配置" title="斗地主配置" @click="mobileConfigOpen = true">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="3.1" stroke="currentColor" stroke-width="1.35" />
        <path d="M19.3 13.3a7.7 7.7 0 0 0 0-2.6l1.7-1.3-1.9-3.3-2 .8a7.5 7.5 0 0 0-2.2-1.3l-.3-2.1h-3.8l-.3 2.1a7.5 7.5 0 0 0-2.2 1.3l-2-.8-1.9 3.3 1.7 1.3a7.7 7.7 0 0 0 0 2.6l-1.7 1.3 1.9 3.3 2-.8a7.5 7.5 0 0 0 2.2 1.3l.3 2.1h3.8l.3-2.1a7.5 7.5 0 0 0 2.2-1.3l2 .8 1.9-3.3-1.7-1.3Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" />
      </svg>
    </button>
  </div>

  <BaseModal v-if="mobileConfigOpen && !online" title="斗地主配置" eyebrow="SETTINGS" @close="mobileConfigOpen = false">
    <div class="mobile-config-row">
      <span>AI 难度</span>
      <select v-model="difficulty">
        <option v-for="level in AI_LEVELS" :key="level.id" :value="level.id">{{ level.label }}</option>
      </select>
    </div>
    <div class="mobile-config-row">
      <span>记牌器</span>
      <button class="btn btn-sm" :class="{ 'auto-on': showCounter }" type="button" @click="showCounter = !showCounter">
        {{ showCounter ? '隐藏' : '显示' }}
      </button>
    </div>
    <div class="mobile-config-row">
      <span>重新开局</span>
      <button class="btn btn-sm" type="button" @click="startGame(); mobileConfigOpen = false">重新开局</button>
    </div>
    <div class="mobile-config-row">
      <span>联机</span>
      <button class="btn btn-sm" type="button" @click="online = true; mobileConfigOpen = false">三人联机</button>
    </div>
    <div class="mobile-config-rules">
      <h4>规则</h4>
      <p v-for="rule in props.game.rules" :key="rule">{{ rule }}</p>
    </div>
  </BaseModal>

  <LandscapeGate game-name="斗地主" />
</template>

<style scoped>
.ddz-main {
  padding: 16px;
}

.ddz-felt {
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

.ddz-table {
  position: relative;
  min-height: 430px;
  overflow: hidden;
}

.ddz-table::before {
  content: "";
  position: absolute;
  inset: 0;
  opacity: 0.16;
  background-image:
    linear-gradient(30deg, transparent 48%, rgba(213, 238, 218, 0.13) 49%, rgba(213, 238, 218, 0.13) 51%, transparent 52%),
    linear-gradient(-30deg, transparent 48%, rgba(213, 238, 218, 0.1) 49%, rgba(213, 238, 218, 0.1) 51%, transparent 52%);
  background-size: 46px 46px;
  mask-image: radial-gradient(80% 80% at 50% 40%, #000, transparent 80%);
  pointer-events: none;
}

.ddz-table::after {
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

.table-vignette {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 60px rgba(0, 0, 0, 0.28);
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

.bottom-cards :deep(.playing-card) {
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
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
  letter-spacing: 0.04em;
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
  letter-spacing: 0.06em;
  vertical-align: 1px;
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

.seat-right .seat-bubble {
  left: 50%;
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

.seat-right .bid-tag {
  right: auto;
  left: 3px;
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

.thinking-line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  color: rgba(196, 220, 201, 0.5);
  font-size: calc((10px) * var(--text-scale, 1));
}

.thinking {
  display: inline-flex;
  gap: 3px;
}

.thinking i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--jade);
  animation: blink 1.1s ease-in-out infinite;
}

.thinking i:nth-child(2) {
  animation-delay: 0.15s;
}

.thinking i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes blink {
  0%,
  100% {
    opacity: 0.2;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-2px);
  }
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
  letter-spacing: 0.04em;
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
  margin-top: 2px;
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
  letter-spacing: 0.04em;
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
  letter-spacing: 0.04em;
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
  padding: 17px 14px 14px;
}

.counter-strip {
  margin: 9px 14px 0;
  padding: 7px 8px;
  border: 1px solid rgba(var(--line-rgb), 0.09);
  border-radius: 9px;
  background: rgba(6, 13, 9, 0.32);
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
  gap: 4px;
  margin-top: 5px;
  overflow-x: auto;
  scrollbar-width: none;
}

.counter-chips::-webkit-scrollbar {
  display: none;
}

.counter-chip {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-width: 25px;
  padding: 2px 5px;
  border: 1px solid rgba(var(--line-rgb), 0.08);
  border-radius: 4px;
  color: var(--text-soft);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
  justify-content: center;
}

.counter-chip b {
  color: var(--gold);
  font-weight: 600;
}

.counter-chip.empty {
  opacity: 0.35;
}

.side-ai {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed rgba(var(--line-rgb), 0.07);
}

.level-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  margin-top: 6px;
}

.level-row button {
  height: 27px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
  cursor: pointer;
}

.level-row button.active {
  border-color: rgba(var(--gold-rgb), 0.3);
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
}

.counter-toggle {
  width: 100%;
  height: 29px;
  margin-top: 8px;
  border: 1px dashed var(--line);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.counter-toggle.active {
  border-color: rgba(var(--gold-rgb), 0.25);
  color: var(--gold);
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

.hand-cards :deep(.playing-card:hover) {
  z-index: 8;
}

.hand-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 5px 1px;
}

.hand-hint {
  color: var(--muted);
}

.hand-hint svg {
  width: 14px;
  height: 14px;
}

.main-actions {
  display: flex;
  gap: 8px;
}

.pass-btn {
  min-width: 78px;
  border-color: rgba(var(--line-rgb), 0.15);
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
  letter-spacing: 0.05em;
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

.ddz-history li:last-child {
  border-bottom: 0;
}

.history-player {
  flex: 0 0 auto;
  width: 27px;
  color: var(--muted);
}

.history-player.me {
  color: var(--jade);
}

.history-combo {
  flex: 0 0 auto;
  color: var(--text-soft);
  font-size: calc((9px) * var(--text-scale, 1));
}

.history-pass {
  flex: 0 0 auto;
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

@media (max-width: 1120px) {
  .ddz-table {
    min-height: 410px;
  }

  .seat {
    width: 135px;
  }

  .seat-left {
    left: 10px;
  }

  .seat-right {
    right: 10px;
  }
}

@media (max-width: 840px) {
  .ddz-table {
    min-height: 420px;
  }

  .seat-left,
  .seat-right {
    top: 105px;
  }

  .table-center {
    width: 66%;
  }
}

@media (max-width: 680px) {
  .ddz-main {
    padding: 10px;
  }

  .ddz-table {
    min-height: 390px;
  }

  .seat {
    top: 92px !important;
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
    top: 55%;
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

  .table-top {
    gap: 10px;
  }

  .pot-badge {
    margin-top: 13px;
    padding: 0 7px;
    font-size: calc((8px) * var(--text-scale, 1));
  }

  .you-strip {
    bottom: 8px;
    left: 8px;
    padding: 4px 8px 4px 4px;
  }

  .you-avatar {
    width: 27px;
    height: 27px;
    font-size: calc((11px) * var(--text-scale, 1));
  }

  .hand-area {
    padding-top: 12px;
  }

  .hand-head {
    padding-bottom: 2px;
  }

  .selected-status {
    font-size: calc((9px) * var(--text-scale, 1));
  }

  .hand-cards {
    --card-w: clamp(31px, 8.1vw, 42px);
    scroll-snap-type: x proximity;
    -webkit-overflow-scrolling: touch;
  }

  .hand-cards :deep(.playing-card) {
    --card-w: clamp(31px, 8.1vw, 42px);
    scroll-snap-align: start;
  }

  .hand-area {
    padding-bottom: calc(76px + env(safe-area-inset-bottom));
  }

  .hand-actions {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 75;
    justify-content: center;
    gap: 16px;
    padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
    border-top: 1px solid rgba(var(--line-rgb), 0.1);
    background: var(--dock-bg);
    backdrop-filter: blur(16px);
  }

  .play-layout {
    padding-bottom: calc(82px + env(safe-area-inset-bottom));
  }

  .hand-hint {
    min-width: 68px;
  }

  .play-btn {
    min-width: 85px;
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

  .ddz-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 4px 6px;
  }

  .ddz-table {
    flex: 1;
    min-height: 0;
  }

  .ddz-felt {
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

  .play-layout {
    padding-bottom: 0;
  }
}
.auto-on {
  border-color: rgba(var(--gold-rgb), 0.48);
  background: rgba(var(--gold-rgb), 0.08);
  color: var(--gold);
}
</style>
