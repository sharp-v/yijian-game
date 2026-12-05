<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import PlayingCard from '../components/PlayingCard.vue'
import {
  SUIT_SYMBOLS,
  autoFinishSolitaire,
  canAutoFinish,
  createSolitaireState,
  drawStock,
  moveFoundationToTableau,
  moveTableauToTableau,
  moveToFoundation,
  moveWasteToTableau,
  topCard,
} from '../games/solitaire'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'
import { tapFeedback } from '../lib/haptics'

const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['back'])

const state = ref(createSolitaireState())
const selected = ref(null)
const history = ref([])
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)

const foundations = computed(() => Object.entries(state.value.foundations))
const stockCount = computed(() => state.value.stock.length)
const wasteTop = computed(() => topCard(state.value.waste))
const canAuto = computed(() => canAutoFinish(state.value))
const winCount = computed(() =>
  Object.values(state.value.foundations).reduce((total, pile) => total + pile.length, 0),
)

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function isSelected(type, col, index, suit) {
  const current = selected.value
  if (!current || current.type !== type) return false
  if (type === 'tableau') return current.col === col && index >= current.index
  if (type === 'foundation') return current.suit === suit
  return type === 'waste'
}

function clearResult() {
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  resultRecorded.value = false
}

function newGame(record = true) {
  state.value = createSolitaireState()
  selected.value = null
  history.value = []
  clearResult()
  if (record) recordPlay('solitaire')
  sfx('deal')
}

function apply(next) {
  if (!next?.ok) {
    if (next?.reason) sfx('error')
    return false
  }
  history.value.push({ selected: clone(selected.value), state: clone(state.value) })
  if (history.value.length > 120) history.value.shift()
  state.value = next.state
  selected.value = null
  sfx('flip')
  tapFeedback(6)
  if (state.value.won && !resultRecorded.value) {
    resultRecorded.value = true
    recordResult('solitaire', 'win')
    sfx('win')
    result.value = {
      show: true,
      tone: 'win',
      title: '接龙完成',
      subtitle: `${state.value.moves} 步收齐四组牌`,
    }
  }
  return true
}

function draw() {
  if (state.value.won) return
  selected.value = null
  const next = drawStock(state.value)
  if (!next.ok) return
  history.value.push({ selected: null, state: clone(state.value) })
  state.value = next.state
  sfx('deal')
}

function selectCard(type, col, index, suit) {
  if (state.value.won) return
  if (type === 'tableau') {
    const card = state.value.tableau[col][index]
    if (!card?.faceUp) return
    selected.value = { type, col, index }
  } else if (type === 'waste') {
    selected.value = { type: 'waste' }
  } else if (type === 'foundation') {
    selected.value = { type, suit }
  }
  sfx('click')
}

function selectedCard() {
  const current = selected.value
  if (!current) return null
  if (current.type === 'tableau') return state.value.tableau[current.col]?.[current.index] ?? null
  if (current.type === 'waste') return wasteTop.value
  if (current.type === 'foundation') return topCard(state.value.foundations[current.suit])
  return null
}

function clickColumn(col) {
  const current = selected.value
  if (!current) return
  if (current.type === 'tableau') {
    apply(moveTableauToTableau(state.value, current.col, current.index, col))
  } else if (current.type === 'waste') {
    apply(moveWasteToTableau(state.value, col))
  } else if (current.type === 'foundation') {
    apply(moveFoundationToTableau(state.value, current.suit, col))
  }
}

function clickFoundation(suit) {
  const current = selected.value
  if (current && current.type !== 'foundation') {
    const card = selectedCard()
    if (card && card.suit !== suit) {
      sfx('error')
      return
    }
    apply(moveToFoundation(state.value, current))
    return
  }
  if (!current) selectCard('foundation', null, null, suit)
}

function clickWaste() {
  if (selected.value) return
  if (wasteTop.value) selectCard('waste')
}

function autoFoundation(type, col, index, suit) {
  const source = type === 'tableau'
    ? { type: 'tableau', col, suit }
    : { type: 'waste' }
  const card = type === 'tableau' ? topCard(state.value.tableau[col]) : wasteTop.value
  if (!card || card.suit !== suit) {
    if (card) apply(moveToFoundation(state.value, source))
    return
  }
  apply(moveToFoundation(state.value, source))
}

function clickCard(type, col, index, suit) {
  const current = selected.value
  if (current) {
    if (current.type === 'tableau' && type === 'tableau' && current.col !== col) {
      clickColumn(col)
      return
    }
    if (current.type === 'waste' && type === 'tableau') {
      clickColumn(col)
      return
    }
    if (current.type === 'foundation' && type === 'tableau') {
      clickColumn(col)
      return
    }
    if (type === 'foundation') {
      clickFoundation(suit)
      return
    }
  }
  selectCard(type, col, index, suit)
}

function autoCollect() {
  if (!canAuto.value) return
  const next = autoFinishSolitaire(state.value)
  if (!next.ok) return
  apply({ ok: true, state: next.state })
  tapFeedback(10)
  sfx('deal')
}

function undo() {
  if (!history.value.length) return
  const previous = history.value.pop()
  state.value = previous.state
  selected.value = previous.selected
  clearResult()
  sfx('click')
}

function onKey(event) {
  if (event.key === 'z' || event.key === 'Z') {
    event.preventDefault()
    undo()
  } else if (event.key === 'n' || event.key === 'N') {
    event.preventDefault()
    newGame()
  } else if (event.key === ' ') {
    event.preventDefault()
    draw()
  } else if (event.key === 'a' || event.key === 'A') {
    event.preventDefault()
    autoCollect()
  }
}

onMounted(() => {
  recordPlay('solitaire')
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm auto-collect-btn" type="button" :disabled="!canAuto" @click="autoCollect">自动收牌</button>
      <button class="btn btn-sm" type="button" :disabled="!history.length" @click="undo">撤销</button>
      <button class="btn btn-sm" type="button" @click="newGame()">重开</button>
    </template>

    <div class="play-layout">
      <section class="play-main solitaire-main">
        <div class="solitaire-toolbar">
          <button class="sol-stock" type="button" @click="draw" :disabled="state.won">
            <span v-if="stockCount" class="sol-stock-stack">
              <i v-for="n in Math.min(3, stockCount)" :key="n"></i>
            </span>
            <span class="sol-stock-label">牌堆 {{ stockCount }}</span>
          </button>
          <button class="sol-waste" type="button" :class="{ selected: selected?.type === 'waste' }" @click="clickWaste">
            <PlayingCard v-if="wasteTop" :card="wasteTop" mini />
            <span v-else class="sol-empty">空</span>
          </button>
          <div class="sol-foundations">
            <button
              v-for="[suit, pile] in foundations"
              :key="suit"
              type="button"
              class="sol-foundation"
              :class="{ selected: selected?.type === 'foundation' && selected.suit === suit }"
              @click="clickFoundation(suit)"
            >
              <PlayingCard
                v-if="pile.length"
                :card="pile[pile.length - 1]"
                mini
              />
              <span v-else class="sol-foundation-mark">{{ SUIT_SYMBOLS[suit] }}</span>
            </button>
          </div>
          <span class="sol-progress">收集 {{ winCount }}/52</span>
        </div>

        <div class="solitaire-tableau">
          <div
            v-for="(pile, col) in state.tableau"
            :key="col"
            class="sol-column"
            @click.self="clickColumn(col)"
          >
            <span v-if="!pile.length" class="sol-column-empty" @click="clickColumn(col)"></span>
            <div
              v-for="(card, index) in pile"
              :key="card.id"
              class="sol-card-wrap"
              :class="{ selected: isSelected('tableau', col, index) }"
              @click.stop="clickCard('tableau', col, index, card.suit)"
              @dblclick.stop="autoFoundation('tableau', col, index, card.suit)"
            >
              <PlayingCard :card="card" :face-down="!card.faceUp" mini />
            </div>
          </div>
        </div>

        <div class="solitaire-foot">
          <span>{{ state.moves }} 步</span>
          <span>点击选牌，再点目标列；双击收牌</span>
          <span>空格翻牌 · Z 撤销 · A 自动收牌 · N 重开</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>本局</span><span>SOLITAIRE</span></div>
          <div class="side-row"><span class="label">已收集</span><span class="value">{{ winCount }} / 52</span></div>
          <div class="side-row"><span class="label">步数</span><span class="value">{{ state.moves }}</span></div>
          <div class="side-row"><span class="label">牌堆</span><span class="value">{{ stockCount }} 张</span></div>
          <div class="side-row"><span class="label">回收堆</span><span class="value">{{ state.waste.length }} 张</span></div>
        </div>
        <div class="side-card">
          <div class="side-card-title"><span>接龙规则</span><span>KLONDIKE</span></div>
          <p class="sol-rule">牌列按红黑交替、点数递减叠放；空列只能放 K。</p>
          <p class="sol-rule">四组基础堆从 A 开始，同花色按点数递增收牌。</p>
          <p class="sol-rule">每次从牌堆翻 3 张到回收堆，牌堆空后可循环翻回。</p>
          <p class="sol-rule">把 52 张牌全部收进基础堆即获胜。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      @restart="newGame()"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.solitaire-main {
  display: flex;
  flex-direction: column;
  gap: 11px;
  min-width: 0;
}

.solitaire-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.sol-stock,
.sol-waste,
.sol-foundation {
  position: relative;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.sol-stock {
  width: 42px;
  height: 55px;
  border: 1px dashed rgba(var(--line-rgb), 0.25);
  border-radius: 5px;
}

.sol-stock-stack {
  position: relative;
  width: 30px;
  height: 42px;
}

.sol-stock-stack i {
  position: absolute;
  inset: 0;
  border: 1px solid rgba(222, 196, 145, 0.28);
  border-radius: 4px;
  background: linear-gradient(145deg, #2c5240, #173326);
}

.sol-stock-stack i:nth-child(2) { transform: translate(2px, -2px); }
.sol-stock-stack i:nth-child(3) { transform: translate(4px, -4px); }

.sol-stock-label {
  position: absolute;
  bottom: -14px;
  left: 50%;
  transform: translateX(-50%);
  color: var(--faint);
  font-size: calc((7px) * var(--text-scale, 1));
  white-space: nowrap;
}

.sol-waste {
  width: 42px;
  height: 55px;
  border-radius: 5px;
}

.sol-waste.selected,
.sol-foundation.selected {
  box-shadow: 0 0 0 2px rgba(var(--gold-rgb), 0.55);
  border-radius: 5px;
}

.sol-empty {
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.sol-foundations {
  display: flex;
  gap: 5px;
  margin-left: auto;
}

.sol-foundation {
  width: 42px;
  height: 55px;
  border: 1px dashed rgba(var(--line-rgb), 0.2);
  border-radius: 5px;
}

.sol-foundation-mark {
  color: var(--faint);
  font-size: 18px;
}

.sol-progress {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  white-space: nowrap;
}

.solitaire-tableau {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px;
  min-height: 420px;
  padding: 8px 4px 20px;
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(5, 12, 8, 0.28);
}

.sol-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  min-height: 360px;
  padding: 2px;
  border-radius: 5px;
}

.sol-column-empty {
  width: 100%;
  height: 64px;
  border: 1px dashed rgba(var(--line-rgb), 0.18);
  border-radius: 5px;
}

.sol-card-wrap {
  --sol-card-w: clamp(31px, 5.4vw, 54px);
  width: var(--sol-card-w);
  height: calc(var(--sol-card-w) * 1.4);
  margin-top: calc(var(--sol-card-w) * -0.62);
  border-radius: 5px;
}

.sol-card-wrap:first-of-type {
  margin-top: 0;
}

.sol-card-wrap :deep(.playing-card) {
  --card-w: var(--sol-card-w);
}

.sol-card-wrap.selected :deep(.playing-card) {
  box-shadow: 0 0 0 2px rgba(var(--gold-rgb), 0.75), 0 8px 18px rgba(0, 0, 0, 0.3);
  transform: translateY(-3px);
}

.solitaire-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.sol-rule {
  margin-top: 7px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.7;
}

@media (max-width: 600px) {
  .solitaire-toolbar {
    gap: 6px;
  }

  .sol-foundation,
  .sol-waste,
  .sol-stock {
    width: 37px;
    height: 50px;
  }

  .sol-progress {
    display: none;
  }

  .solitaire-tableau {
    min-height: 380px;
    gap: 3px;
  }

  .sol-card-wrap {
    --sol-card-w: clamp(29px, 10vw, 42px);
  }
}

@media (orientation: landscape) and (max-height: 500px) {
  .play-layout {
    display: block;
  }

  .play-side {
    display: none;
  }

  .solitaire-main {
    padding: 8px;
  }

  .solitaire-toolbar {
    gap: 5px;
  }

  .sol-foundation,
  .sol-waste,
  .sol-stock {
    width: 34px;
    height: 44px;
  }

  .sol-stock-stack {
    width: 26px;
    height: 36px;
  }

  .sol-stock-label {
    display: none;
  }

  .sol-progress {
    font-size: calc((7px) * var(--text-scale, 1));
  }

  .solitaire-tableau {
    height: calc(100dvh - 205px);
    min-height: 0;
    gap: 3px;
  }

  .sol-column {
    min-height: 0;
  }

  .sol-column-empty {
    height: 44px;
  }

  .sol-card-wrap {
    --sol-card-w: clamp(22px, 3.4vw, 32px);
  }

  .solitaire-foot {
    display: none;
  }
}
</style>
