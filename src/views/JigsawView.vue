<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  JIGSAW_SIZES,
  PUZZLE_IMAGE,
  createSolvedJigsaw,
  isJigsawSolved,
  jigsawProgress,
  puzzleTileOffset,
  shuffleJigsaw,
  swapJigsawTiles,
} from '../games/jigsaw'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'
import { tapFeedback } from '../lib/haptics'

const props = defineProps({ game: { type: Object, required: true } })
defineEmits(['back'])

const BEST_KEY = 'yijian.jigsaw.best.v1'
const size = ref(3)
const tiles = ref(createSolvedJigsaw(3))
const firstPick = ref(null)
const moves = ref(0)
const seconds = ref(0)
const started = ref(false)
const showPreview = ref(false)
const won = ref(false)
const best = ref(readBest())
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
let timer = null

const progress = computed(() => Math.round(jigsawProgress(tiles.value) * 100))
const timeLabel = computed(() => {
  const minutes = Math.floor(seconds.value / 60)
  const rest = seconds.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
})

function readBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}')
  } catch {
    return {}
  }
}

function saveBest() {
  if (!best.value[size.value] || moves.value < best.value[size.value]) {
    best.value = { ...best.value, [size.value]: moves.value }
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(best.value))
    } catch {
      /* noop */
    }
  }
}

function stopTimer() {
  if (timer) window.clearInterval(timer)
  timer = null
}

function startTimer() {
  if (timer) return
  started.value = true
  timer = window.setInterval(() => {
    seconds.value += 1
  }, 1000)
}

function newGame(nextSize = size.value) {
  stopTimer()
  size.value = nextSize
  tiles.value = shuffleJigsaw(nextSize)
  firstPick.value = null
  moves.value = 0
  seconds.value = 0
  started.value = false
  won.value = false
  showPreview.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  recordPlay('jigsaw')
  sfx('deal')
}

function tileStyle(value) {
  const offset = puzzleTileOffset(value, size.value)
  return {
    backgroundImage: `url("${PUZZLE_IMAGE}")`,
    backgroundSize: `${size.value * 100}% ${size.value * 100}%`,
    backgroundPosition: `${offset.x}% ${offset.y}%`,
  }
}

function pickTile(index) {
  if (won.value) return
  startTimer()
  if (firstPick.value === null) {
    firstPick.value = index
    sfx('click')
    tapFeedback(5)
    return
  }
  if (firstPick.value === index) {
    firstPick.value = null
    return
  }
  tiles.value = swapJigsawTiles(tiles.value, firstPick.value, index)
  firstPick.value = null
  moves.value += 1
  sfx('flip')
  tapFeedback(6)
  if (isJigsawSolved(tiles.value)) finish()
}

function finish() {
  stopTimer()
  won.value = true
  saveBest()
  recordResult('jigsaw', 'win')
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '拼图完成',
    subtitle: `${size.value}×${size.value} · ${moves.value} 步 · ${timeLabel.value}`,
  }
}

function changeSize(nextSize) {
  newGame(nextSize)
}

onBeforeUnmount(stopTimer)
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="newGame()">打乱</button>
      <button class="btn btn-sm" type="button" @click="showPreview = !showPreview">{{ showPreview ? '关闭预览' : '预览' }}</button>
    </template>

    <div class="play-layout">
      <section class="play-main jigsaw-main">
        <div class="jigsaw-toolbar">
          <div class="jigsaw-sizes">
            <button
              v-for="option in JIGSAW_SIZES"
              :key="option"
              type="button"
              :class="{ active: size === option }"
              @click="changeSize(option)"
            >
              {{ option }}×{{ option }}
            </button>
          </div>
          <div class="jigsaw-stats">
            <span>{{ moves }} 步</span>
            <span>{{ timeLabel }}</span>
            <span>{{ progress }}%</span>
          </div>
        </div>

        <div class="jigsaw-stage">
          <div class="jigsaw-board" :style="{ '--jigsaw-size': size }">
            <button
              v-for="(value, index) in tiles"
              :key="index"
              type="button"
              class="jigsaw-tile"
              :class="{ picked: firstPick === index, correct: value === index }"
              :style="tileStyle(value)"
              :aria-label="`第 ${index + 1} 格`"
              @click="pickTile(index)"
            ></button>
          </div>

          <div v-if="showPreview" class="jigsaw-preview" :style="{ backgroundImage: `url(${PUZZLE_IMAGE})` }">
            <span>原图预览</span>
          </div>
        </div>

        <div class="jigsaw-foot">
          <span>点击两张图交换位置</span>
          <span v-if="best[size]">最佳：{{ best[size] }} 步</span>
          <span v-else>还没有通关记录</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>本局</span><span>JIGSAW</span></div>
          <div class="side-row"><span class="label">难度</span><span class="value">{{ size }} × {{ size }}</span></div>
          <div class="side-row"><span class="label">步数</span><span class="value">{{ moves }}</span></div>
          <div class="side-row"><span class="label">用时</span><span class="value">{{ timeLabel }}</span></div>
          <div class="side-row"><span class="label">完成度</span><span class="value">{{ progress }}%</span></div>
        </div>
        <div class="side-card">
          <div class="side-card-title"><span>玩法</span><span>RULES</span></div>
          <p class="jigsaw-rule">点击第一张图选中，再点击第二张图交换位置。</p>
          <p class="jigsaw-rule">把每一块放回正确位置，拼回完整山水图即完成。</p>
          <p class="jigsaw-rule">支持 3×3、4×4、5×5 三档难度。</p>
          <p class="jigsaw-rule">可随时打开原图预览辅助记忆。</p>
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
.jigsaw-main {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.jigsaw-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.jigsaw-sizes {
  display: flex;
  gap: 4px;
}

.jigsaw-sizes button {
  height: 28px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: transparent;
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
}

.jigsaw-sizes button.active {
  border-color: rgba(var(--gold-rgb), 0.32);
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
}

.jigsaw-stats {
  display: flex;
  gap: 12px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((9px) * var(--text-scale, 1));
}

.jigsaw-stage {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 0;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(5, 12, 8, 0.28);
}

.jigsaw-board {
  display: grid;
  grid-template-columns: repeat(var(--jigsaw-size), minmax(0, 1fr));
  width: min(66vh, 560px, 100%);
  aspect-ratio: 900 / 700;
  gap: 2px;
  padding: 3px;
  border-radius: 5px;
  background: rgba(8, 16, 11, 0.7);
}

.jigsaw-tile {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background-color: #1a2b21;
  background-repeat: no-repeat;
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.22);
  transition: transform 0.14s ease, filter 0.14s ease, box-shadow 0.14s ease;
}

.jigsaw-tile:hover {
  filter: brightness(1.12);
  z-index: 1;
}

.jigsaw-tile.picked {
  z-index: 2;
  box-shadow: 0 0 0 3px rgba(255, 218, 126, 0.9), 0 8px 18px rgba(0, 0, 0, 0.3);
  transform: scale(1.03);
}

.jigsaw-tile.correct {
  box-shadow: inset 0 0 0 1px rgba(127, 214, 173, 0.28);
}

.jigsaw-preview {
  position: absolute;
  right: 18px;
  bottom: 18px;
  width: min(180px, 42%);
  aspect-ratio: 900 / 700;
  border: 1px solid rgba(255, 220, 140, 0.45);
  border-radius: 5px;
  background-size: cover;
  background-position: center;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.4);
}

.jigsaw-preview span {
  position: absolute;
  left: 6px;
  bottom: 5px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(8, 16, 11, 0.72);
  color: var(--gold);
  font-size: calc((8px) * var(--text-scale, 1));
}

.jigsaw-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: var(--faint);
  font-size: calc((8px) * var(--text-scale, 1));
}

.jigsaw-rule {
  margin-top: 7px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  line-height: 1.7;
}

@media (max-width: 600px) {
  .jigsaw-toolbar {
    gap: 6px;
  }

  .jigsaw-sizes button {
    padding: 0 8px;
  }

  .jigsaw-stats {
    gap: 7px;
  }

  .jigsaw-board {
    width: min(86vw, 430px);
  }

  .jigsaw-preview {
    width: 38%;
    right: 10px;
    bottom: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .jigsaw-tile {
    transition: none;
  }
}
</style>
