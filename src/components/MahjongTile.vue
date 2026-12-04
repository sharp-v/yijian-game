<script setup>
import { computed } from 'vue'
import { tileLabel } from '../games/mahjong'

const props = defineProps({
  tile: { type: Object, default: null },
  faceDown: { type: Boolean, default: false },
  selected: { type: Boolean, default: false },
  small: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

defineEmits(['select'])

const CHINESE_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const HONORS = ['东', '南', '西', '北', '中', '发', '白']

const isHonor = computed(() => props.tile?.suit === 'z')
const suitChar = computed(() => {
  if (!props.tile) return ''
  if (props.tile.suit === 'm') return '万'
  if (props.tile.suit === 'p') return '筒'
  if (props.tile.suit === 's') return '条'
  return ''
})
const honorChar = computed(() => {
  if (!props.tile || props.tile.suit !== 'z') return ''
  return HONORS[props.tile.rank - 1] ?? ''
})
const chineseNumeral = computed(() => CHINESE_NUMERALS[(props.tile?.rank ?? 1) - 1] ?? '')
const aria = computed(() => (props.tile ? tileLabel(props.tile) : '牌背'))
</script>

<template>
  <button
    type="button"
    class="mj-tile"
    :class="{
      'is-small': small,
      'is-selected': selected,
      'is-back': faceDown,
      'is-disabled': disabled,
      honor: isHonor,
    }"
    :disabled="disabled"
    :aria-label="aria"
    :aria-pressed="selected"
    @click="$emit('select', tile)"
  >
    <template v-if="faceDown">
      <span class="mj-back-frame"></span>
      <span class="mj-back-seal">弈</span>
    </template>

    <template v-else-if="tile">
      <span class="mj-face">
        <span v-if="!isHonor" class="mj-corner">
          <b>{{ tile.rank }}</b>
          <i>{{ suitChar }}</i>
        </span>

        <span v-if="isHonor" class="mj-honor" :class="`honor-${tile.rank}`">{{ honorChar }}</span>

        <span v-else-if="tile.suit === 'm'" class="mj-characters">
          <b>{{ chineseNumeral }}</b>
          <i>萬</i>
        </span>

        <span
          v-else
          class="mj-suit-pattern"
          :class="[tile.suit === 'p' ? 'pips' : 'bamboo', `count-${tile.rank}`]"
        >
          <i v-for="n in tile.rank" :key="n"></i>
        </span>
      </span>
    </template>
  </button>
</template>

<style scoped>
.mj-tile {
  --tile-w: 44px;
  position: relative;
  flex: 0 0 auto;
  width: var(--tile-w);
  height: calc(var(--tile-w) * 1.35);
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(52, 42, 29, 0.3);
  border-radius: calc(var(--tile-w) * 0.1);
  background:
    linear-gradient(155deg, #fffaf0 0%, #f2e7d4 58%, #e4d4b8 100%);
  color: #26342c;
  cursor: pointer;
  box-shadow:
    0 3px 7px rgba(0, 0, 0, 0.25),
    inset 0 0 0 1px rgba(255, 255, 255, 0.55),
    inset 0 -3px 0 rgba(137, 110, 74, 0.12);
  animation: tile-enter 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
  transition:
    transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.18s,
    filter 0.18s;
  -webkit-tap-highlight-color: transparent;
}

@keyframes tile-enter {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.98);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mj-tile {
    animation: none;
  }
}

.mj-tile.is-small {
  --tile-w: 30px;
}

.mj-tile.is-back {
  border-color: rgba(222, 196, 145, 0.25);
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.06), transparent 45%),
    linear-gradient(155deg, #294c3b, #173326);
  cursor: default;
}

.mj-tile.is-disabled {
  cursor: default;
}

.mj-tile:not(.is-back):not(.is-disabled):hover {
  transform: translateY(-4px);
  box-shadow:
    0 8px 16px rgba(0, 0, 0, 0.3),
    inset 0 0 0 1px rgba(255, 255, 255, 0.6),
    inset 0 -3px 0 rgba(137, 110, 74, 0.14);
}

.mj-tile.is-selected {
  transform: translateY(-14px);
  border-color: rgba(155, 212, 173, 0.8);
  box-shadow:
    0 12px 22px rgba(0, 0, 0, 0.3),
    0 0 0 2px rgba(94, 185, 135, 0.26);
}

.mj-face {
  position: absolute;
  inset: 3px;
  display: block;
  overflow: hidden;
  border: 1px solid rgba(103, 79, 48, 0.16);
  border-radius: calc(var(--tile-w) * 0.065);
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.38), transparent 45%),
    linear-gradient(165deg, #fffdf6, #f6edda 64%, #eadcc2);
}

.mj-corner {
  position: absolute;
  top: 5%;
  left: 7%;
  display: flex;
  align-items: baseline;
  gap: 1px;
  color: #405947;
  line-height: 1;
}

.mj-corner b {
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.17)) * var(--text-scale, 1));
  font-weight: 600;
}

.mj-corner i {
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.12)) * var(--text-scale, 1));
  font-style: normal;
}

.mj-characters {
  position: absolute;
  inset: 19% 8% 8%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  color: #31473a;
  line-height: 0.92;
}

.mj-characters b {
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.39)) * var(--text-scale, 1));
  font-weight: 600;
}

.mj-characters i {
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.24)) * var(--text-scale, 1));
  font-style: normal;
  letter-spacing: 0.04em;
}

.mj-suit-pattern {
  position: absolute;
  inset: 25% 10% 9%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 2%;
  place-items: center;
}

.mj-suit-pattern i {
  display: block;
  width: 72%;
  aspect-ratio: 1;
}

.mj-suit-pattern.pips i {
  border-radius: 50%;
  background:
    radial-gradient(circle at 34% 28%, rgba(255, 255, 255, 0.72), transparent 26%),
    radial-gradient(circle at 50% 50%, #4b7894 0 54%, #31576d 55% 100%);
  box-shadow: inset 0 0 0 1px rgba(24, 52, 67, 0.3), 0 1px 1px rgba(0, 0, 0, 0.15);
}

.mj-suit-pattern.pips i:nth-child(3n + 2) {
  background:
    radial-gradient(circle at 34% 28%, rgba(255, 255, 255, 0.7), transparent 26%),
    radial-gradient(circle at 50% 50%, #b55f4d 0 54%, #8d4137 55% 100%);
}

.mj-suit-pattern.bamboo i {
  position: relative;
  width: 42%;
  height: 82%;
  border-radius: 40% 40% 28% 28%;
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.22), transparent 35%),
    linear-gradient(180deg, #4f8e68, #2f6849 72%, #23523a);
  box-shadow: inset 0 0 0 1px rgba(23, 65, 43, 0.28), 0 1px 1px rgba(0, 0, 0, 0.12);
}

.mj-suit-pattern.bamboo i::after {
  content: "";
  position: absolute;
  top: 32%;
  left: 29%;
  width: 42%;
  height: 1px;
  background: rgba(237, 245, 227, 0.55);
  box-shadow: 0 7px 0 rgba(237, 245, 227, 0.4);
}

.mj-suit-pattern.bamboo i:nth-child(3n + 2) {
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.2), transparent 35%),
    linear-gradient(180deg, #b86652, #92463a 72%, #713128);
}

.mj-suit-pattern.count-1 i {
  grid-column: 2;
  grid-row: 2;
  width: 90%;
  height: 90%;
}

.mj-suit-pattern.bamboo.count-1 i {
  width: 34%;
  height: 92%;
}

.mj-suit-pattern.count-2 i:nth-child(1) {
  grid-column: 2;
  grid-row: 1;
}

.mj-suit-pattern.count-2 i:nth-child(2) {
  grid-column: 2;
  grid-row: 3;
}

.mj-suit-pattern.count-3 i:nth-child(1) {
  grid-column: 1;
  grid-row: 1;
}

.mj-suit-pattern.count-3 i:nth-child(2) {
  grid-column: 2;
  grid-row: 2;
}

.mj-suit-pattern.count-3 i:nth-child(3) {
  grid-column: 3;
  grid-row: 3;
}

.mj-suit-pattern.count-4 i:nth-child(1) {
  grid-column: 1;
  grid-row: 1;
}

.mj-suit-pattern.count-4 i:nth-child(2) {
  grid-column: 3;
  grid-row: 1;
}

.mj-suit-pattern.count-4 i:nth-child(3) {
  grid-column: 1;
  grid-row: 3;
}

.mj-suit-pattern.count-4 i:nth-child(4) {
  grid-column: 3;
  grid-row: 3;
}

.mj-suit-pattern.count-5 i:nth-child(1) {
  grid-column: 1;
  grid-row: 1;
}

.mj-suit-pattern.count-5 i:nth-child(2) {
  grid-column: 3;
  grid-row: 1;
}

.mj-suit-pattern.count-5 i:nth-child(3) {
  grid-column: 2;
  grid-row: 2;
}

.mj-suit-pattern.count-5 i:nth-child(4) {
  grid-column: 1;
  grid-row: 3;
}

.mj-suit-pattern.count-5 i:nth-child(5) {
  grid-column: 3;
  grid-row: 3;
}

.mj-suit-pattern.count-6 i:nth-child(1) {
  grid-column: 1;
  grid-row: 1;
}

.mj-suit-pattern.count-6 i:nth-child(2) {
  grid-column: 3;
  grid-row: 1;
}

.mj-suit-pattern.count-6 i:nth-child(3) {
  grid-column: 1;
  grid-row: 2;
}

.mj-suit-pattern.count-6 i:nth-child(4) {
  grid-column: 3;
  grid-row: 2;
}

.mj-suit-pattern.count-6 i:nth-child(5) {
  grid-column: 1;
  grid-row: 3;
}

.mj-suit-pattern.count-6 i:nth-child(6) {
  grid-column: 3;
  grid-row: 3;
}

.mj-honor {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.5)) * var(--text-scale, 1));
  font-weight: 600;
  color: #334a3a;
}

.mj-tile.honor .honor-5 {
  color: #a74e43;
}

.mj-tile.honor .honor-6 {
  color: #38725a;
}

.mj-tile.honor .honor-7 {
  color: #46627d;
}

.mj-tile.is-small .mj-corner {
  display: none;
}

.mj-tile.is-small .mj-characters,
.mj-tile.is-small .mj-suit-pattern {
  inset: 16% 8% 8%;
}

.mj-back-frame {
  position: absolute;
  inset: 4px;
  border: 1px solid rgba(222, 197, 146, 0.2);
  border-radius: 3px;
}

.mj-back-seal {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: rgba(222, 197, 146, 0.5);
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.42)) * var(--text-scale, 1));
}
</style>
