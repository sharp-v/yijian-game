<script setup>
import { computed } from 'vue'
import { RANK_LABELS } from '../games/doudizhu'

const props = defineProps({
  card: { type: Object, default: null },
  faceDown: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  small: { type: Boolean, default: false },
  mini: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

defineEmits(['select'])

const rankLabel = computed(() => (props.card ? RANK_LABELS[props.card.rank] : ''))
const isJoker = computed(() => Boolean(props.card?.joker))
const label = computed(() => {
  if (!props.card) return '牌背'
  return `${rankLabel.value}${props.card.symbol ?? ''}`
})
</script>

<template>
  <button
    type="button"
    class="playing-card"
    :class="{
      red: card?.red,
      black: !card?.red,
      joker: isJoker,
      selected,
      'is-small': small,
      'is-mini': mini,
      'is-back': faceDown,
      'is-disabled': disabled,
    }"
    :disabled="disabled"
    :aria-label="label"
    :aria-pressed="selected"
    @click="$emit('select', card)"
  >
    <template v-if="faceDown">
      <span class="card-back">
        <span class="back-frame"></span>
        <span class="back-seal">弈</span>
      </span>
    </template>
    <template v-else-if="card">
      <span v-if="!isJoker" class="corner">
        <strong>{{ rankLabel }}</strong>
        <em>{{ card.symbol }}</em>
      </span>
      <span v-if="!isJoker" class="card-center">{{ card.symbol }}</span>
      <span v-else class="joker-body">
        <strong>{{ card.rank === 17 ? '大' : '小' }}</strong>
        <strong>{{ card.rank === 17 ? '王' : '王' }}</strong>
      </span>
      <span v-if="!isJoker" class="corner bottom">
        <strong>{{ rankLabel }}</strong>
        <em>{{ card.symbol }}</em>
      </span>
    </template>
  </button>
</template>

<style scoped>
.playing-card {
  --card-w: 58px;
  position: relative;
  flex: 0 0 auto;
  width: var(--card-w);
  height: calc(var(--card-w) * 1.4);
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(52, 42, 29, 0.28);
  border-radius: calc(var(--card-w) * 0.09);
  background: linear-gradient(155deg, #fbf6e9, #ede2cc 70%, #e2d3b8);
  color: #20221d;
  font-family: var(--font-sans);
  text-align: left;
  cursor: pointer;
  box-shadow:
    0 3px 7px rgba(0, 0, 0, 0.26),
    inset 0 0 0 1px rgba(255, 255, 255, 0.45);
  animation: card-enter 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
  transition:
    transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.18s,
    filter 0.18s;
  -webkit-tap-highlight-color: transparent;
}

@keyframes card-enter {
  from {
    opacity: 0;
    transform: translateY(7px) scale(0.97);
  }
}

@media (prefers-reduced-motion: reduce) {
  .playing-card {
    animation: none;
  }
}

.playing-card.is-small {
  --card-w: 44px;
}

.playing-card.is-mini {
  --card-w: 32px;
}

.playing-card.is-back {
  border-color: rgba(222, 196, 145, 0.25);
  background: #22372d;
  cursor: default;
}

.playing-card.is-disabled {
  cursor: default;
}

.playing-card:not(.is-back):not(.is-disabled):hover {
  transform: translateY(-5px);
  box-shadow:
    0 8px 16px rgba(0, 0, 0, 0.32),
    inset 0 0 0 1px rgba(255, 255, 255, 0.5);
}

.playing-card.selected {
  transform: translateY(-18px);
  box-shadow:
    0 12px 22px rgba(0, 0, 0, 0.34),
    0 0 0 2px rgba(var(--accent-rgb), 0.85);
}

.playing-card.selected:hover {
  transform: translateY(-20px);
}

.playing-card.red {
  color: #b33f35;
}

.playing-card.black {
  color: #22251f;
}

.corner {
  position: absolute;
  top: calc(var(--card-w) * 0.08);
  left: calc(var(--card-w) * 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 0.95;
}

.corner strong {
  font-family: "Georgia", var(--font-sans);
  font-size: calc((calc(var(--card-w) * 0.27)) * var(--text-scale, 1));
  font-weight: 600;
  letter-spacing: -0.03em;
}

.corner em {
  margin-top: calc(var(--card-w) * 0.015);
  font-size: calc((calc(var(--card-w) * 0.22)) * var(--text-scale, 1));
  font-style: normal;
}

.corner.bottom {
  top: auto;
  left: auto;
  right: calc(var(--card-w) * 0.1);
  bottom: calc(var(--card-w) * 0.08);
  transform: rotate(180deg);
}

.card-center {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -47%);
  font-size: calc((calc(var(--card-w) * 0.46)) * var(--text-scale, 1));
  opacity: 0.92;
}

.playing-card.joker .joker-body {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  font-family: var(--font-display);
  font-size: calc((calc(var(--card-w) * 0.27)) * var(--text-scale, 1));
  line-height: 1.12;
  letter-spacing: 0.05em;
}

.playing-card.joker.red .joker-body {
  color: #b33f35;
}

.playing-card.joker.black .joker-body {
  color: #262821;
}

.playing-card.joker::after {
  content: "";
  position: absolute;
  inset: calc(var(--card-w) * 0.07);
  border: 1px dashed currentColor;
  border-radius: calc(var(--card-w) * 0.055);
  opacity: 0.18;
}

.card-back {
  position: absolute;
  inset: calc(var(--card-w) * 0.055);
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: calc(var(--card-w) * 0.055);
  background:
    repeating-linear-gradient(45deg, rgba(var(--gold-rgb), 0.08) 0 2px, transparent 2px 7px),
    repeating-linear-gradient(-45deg, rgba(var(--gold-rgb), 0.06) 0 2px, transparent 2px 7px),
    linear-gradient(145deg, #2c4639, #1b2d24);
}

.back-frame {
  position: absolute;
  inset: calc(var(--card-w) * 0.07);
  border: 1px solid rgba(var(--gold-rgb), 0.28);
  border-radius: calc(var(--card-w) * 0.035);
}

.back-seal {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: calc(var(--card-w) * 0.42);
  height: calc(var(--card-w) * 0.42);
  border: 1px solid rgba(var(--gold-rgb), 0.32);
  border-radius: 50%;
  color: rgba(var(--gold-rgb), 0.75);
  font-family: var(--font-display);
  font-size: calc((calc(var(--card-w) * 0.22)) * var(--text-scale, 1));
  line-height: 1;
}
</style>
