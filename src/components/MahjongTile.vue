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

const isHonor = computed(() => props.tile?.suit === 'z')
const isRed = computed(() => props.tile?.suit === 'm' || [5, 6].includes(props.tile?.rank))
const isGreen = computed(() => props.tile?.suit === 's' || props.tile?.rank === 6)
const suitChar = computed(() => {
  if (!props.tile) return ''
  if (props.tile.suit === 'm') return '万'
  if (props.tile.suit === 'p') return '筒'
  if (props.tile.suit === 's') return '条'
  return ''
})
const honorChar = computed(() => {
  if (!props.tile || props.tile.suit !== 'z') return ''
  return ['东', '南', '西', '北', '中', '发', '白'][props.tile.rank - 1] ?? ''
})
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
      red: isRed && !isHonor,
      green: isGreen && !isHonor,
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
      <template v-if="isHonor">
        <span class="mj-honor" :class="`honor-${tile.rank}`">{{ honorChar }}</span>
      </template>
      <template v-else>
        <span class="mj-rank">{{ tile.rank }}</span>
        <span class="mj-suit">{{ suitChar }}</span>
      </template>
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
  border: 1px solid rgba(52, 42, 29, 0.28);
  border-radius: calc(var(--tile-w) * 0.1);
  background: linear-gradient(155deg, #fbf6e9, #ede2cc 72%, #e0d0b3);
  color: #26342c;
  cursor: pointer;
  box-shadow:
    0 3px 7px rgba(0, 0, 0, 0.25),
    inset 0 0 0 1px rgba(255, 255, 255, 0.45);
  transition:
    transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.18s,
    filter 0.18s;
  -webkit-tap-highlight-color: transparent;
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
    inset 0 0 0 1px rgba(255, 255, 255, 0.5);
}

.mj-tile.is-selected {
  transform: translateY(-14px);
  border-color: rgba(155, 212, 173, 0.8);
  box-shadow:
    0 12px 22px rgba(0, 0, 0, 0.3),
    0 0 0 2px rgba(94, 185, 135, 0.26);
}

.mj-rank,
.mj-suit {
  position: absolute;
  left: 0;
  width: 100%;
  text-align: center;
  font-family: var(--font-display);
  line-height: 1;
}

.mj-rank {
  top: 17%;
  color: #233b2d;
  font-size: calc((calc(var(--tile-w) * 0.44)) * var(--text-scale, 1));
  font-weight: 600;
}

.mj-suit {
  bottom: 15%;
  color: #466052;
  font-size: calc((calc(var(--tile-w) * 0.3)) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.mj-tile.red .mj-rank,
.mj-tile.red .mj-suit {
  color: #a74e43;
}

.mj-tile.green .mj-rank,
.mj-tile.green .mj-suit {
  color: #38725a;
}

.mj-honor {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  font-family: var(--font-display);
  font-size: calc((calc(var(--tile-w) * 0.5)) * var(--text-scale, 1));
  font-weight: 600;
}

.mj-tile.honor .mj-honor {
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
