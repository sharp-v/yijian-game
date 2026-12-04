<script setup>
import { computed, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  COLORS,
  MASTERMIND_LENGTH,
  MASTERMIND_TURNS,
  colorOf,
  createSecret,
  guessKey,
  scoreGuess,
  validGuess,
} from '../games/mastermind'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const BEST_KEY = 'yijian.mastermind.best.v1'
const secret = ref(createSecret())
const current = ref([])
const history = ref([])
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const resultRecorded = ref(false)
const best = ref(0)

const attempts = computed(() => history.value.length)
const turnsLeft = computed(() => MASTERMIND_TURNS - attempts.value)
const solved = computed(() => history.value.some((row) => row.black === MASTERMIND_LENGTH))
const currentScore = computed(() => (current.value.length === MASTERMIND_LENGTH ? scoreGuess(secret.value, current.value) : null))
const keyHint = computed(() => (current.value.length ? `${current.value.length}/${MASTERMIND_LENGTH} 枚` : '选择四枚颜色'))

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function newGame() {
  secret.value = createSecret()
  current.value = []
  history.value = []
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  recordPlay('mastermind')
  sfx('deal')
}

function addColor(id) {
  if (solved.value || current.value.length >= MASTERMIND_LENGTH) return
  current.value = [...current.value, id]
  sfx('click')
}

function backspace() {
  if (solved.value || !current.value.length) return
  current.value = current.value.slice(0, -1)
  sfx('click')
}

function clearGuess() {
  current.value = []
  sfx('click')
}

function submitGuess() {
  if (solved.value || !validGuess(current.value)) return
  const score = scoreGuess(secret.value, current.value)
  const row = {
    guess: [...current.value],
    black: score.black,
    white: score.white,
    positions: score.positions,
    key: guessKey(current.value),
  }
  history.value = [...history.value, row]
  current.value = []
  if (score.black === MASTERMIND_LENGTH) {
    win()
    return
  }
  if (history.value.length >= MASTERMIND_TURNS) lose()
  else sfx('place')
}

function win() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  if (!best.value || attempts.value < best.value) {
    best.value = attempts.value
    try {
      localStorage.setItem(BEST_KEY, String(best.value))
    } catch {
      /* noop */
    }
  }
  recordResult('mastermind', 'win')
  sfx('win')
  result.value = {
    show: true,
    tone: 'win',
    title: '颜色全部对上了',
    subtitle: `第 ${attempts.value} 次猜中 · 秘密是 ${secret.value.map(colorOf).map((item) => item.name).join(' ')}`,
  }
}

function lose() {
  if (resultRecorded.value) return
  resultRecorded.value = true
  recordResult('mastermind', 'loss')
  sfx('lose')
  result.value = {
    show: true,
    tone: 'loss',
    title: '十次机会用完了',
    subtitle: `秘密是 ${secret.value.map(colorOf).map((item) => item.name).join(' ')}`,
  }
}

onMounted(() => {
  best.value = readBest()
  newGame()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button class="btn btn-sm" type="button" @click="newGame">重新开始</button>
    </template>

    <div class="play-layout">
      <section class="play-main mm-main">
        <div class="mm-status">
          <div>
            <span class="eyebrow">MASTERMIND · {{ turnsLeft }} 次机会</span>
            <strong>{{ solved ? '已破解秘密' : currentScore ? '检查一下，再提交' : '猜出四枚颜色' }}</strong>
          </div>
          <div class="mm-secret" :class="{ revealed: solved || result.tone === 'loss' }">
            <span v-for="(id, index) in secret" :key="index" class="mm-peg secret-peg" :style="{ '--peg': colorOf(id).color }">
              <template v-if="solved || result.tone === 'loss'">{{ colorOf(id).name }}</template>
              <template v-else>?</template>
            </span>
          </div>
        </div>

        <div class="mm-board">
          <div v-for="turn in MASTERMIND_TURNS" :key="turn" class="mm-row" :class="{ active: turn === attempts + 1 && !solved }">
            <span class="mm-row-no">{{ String(turn).padStart(2, '0') }}</span>
            <div v-if="history[turn - 1]" class="mm-guess">
              <span
                v-for="(id, index) in history[turn - 1].guess"
                :key="index"
                class="mm-peg"
                :style="{ '--peg': colorOf(id).color }"
              >{{ colorOf(id).name }}</span>
            </div>
            <div v-else-if="turn === attempts + 1" class="mm-guess current-guess">
              <span
                v-for="index in MASTERMIND_LENGTH"
                :key="index"
                class="mm-peg"
                :class="{ filled: current[index - 1] !== undefined }"
                :style="current[index - 1] !== undefined ? { '--peg': colorOf(current[index - 1]).color } : {}"
              >{{ current[index - 1] !== undefined ? colorOf(current[index - 1]).name : '·' }}</span>
            </div>
            <div v-else class="mm-guess empty-guess">
              <span v-for="index in MASTERMIND_LENGTH" :key="index" class="mm-peg empty-peg"></span>
            </div>

            <div v-if="history[turn - 1]" class="mm-feedback">
              <span v-for="n in history[turn - 1].black" :key="`b${n}`" class="fb fb-black"></span>
              <span v-for="n in history[turn - 1].white" :key="`w${n}`" class="fb fb-white"></span>
              <span v-for="n in MASTERMIND_LENGTH - history[turn - 1].black - history[turn - 1].white" :key="`e${n}`" class="fb fb-empty"></span>
            </div>
            <div v-else class="mm-feedback">
              <span v-for="n in MASTERMIND_LENGTH" :key="n" class="fb fb-empty"></span>
            </div>
          </div>
        </div>

        <div class="mm-current">
          <div class="mm-current-head">
            <span class="eyebrow">YOUR GUESS</span>
            <span>{{ keyHint }}</span>
          </div>
          <div class="mm-current-pegs">
            <span
              v-for="index in MASTERMIND_LENGTH"
              :key="index"
              class="mm-peg big-peg"
              :class="{ filled: current[index - 1] !== undefined }"
              :style="current[index - 1] !== undefined ? { '--peg': colorOf(current[index - 1]).color } : {}"
            >{{ current[index - 1] !== undefined ? colorOf(current[index - 1]).name : '·' }}</span>
          </div>
          <div class="mm-palette">
            <button
              v-for="color in COLORS"
              :key="color.id"
              class="mm-color"
              type="button"
              :style="{ '--peg': color.color }"
              :aria-label="`选择${color.name}色`"
              :disabled="solved || current.length >= MASTERMIND_LENGTH"
              @click="addColor(color.id)"
            >
              <span class="mm-color-dot"></span>
              <span>{{ color.name }}</span>
            </button>
          </div>
          <div class="mm-controls">
            <button class="btn btn-sm" type="button" :disabled="solved || !current.length" @click="backspace">退一格</button>
            <button class="btn btn-sm" type="button" :disabled="solved || !current.length" @click="clearGuess">清空</button>
            <button class="btn btn-sm btn-primary" type="button" :disabled="solved || current.length < MASTERMIND_LENGTH" @click="submitGuess">提交猜测</button>
          </div>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>线索</span><span>FEEDBACK</span></div>
          <div class="mm-legend">
            <span><i class="fb fb-black"></i>颜色与位置都对</span>
            <span><i class="fb fb-white"></i>颜色对，位置不对</span>
            <span><i class="fb fb-empty"></i>没有这个颜色</span>
          </div>
          <div class="side-row"><span class="label">已用次数</span><span class="value">{{ attempts }} / {{ MASTERMIND_TURNS }}</span></div>
          <div class="side-row"><span class="label">最佳成绩</span><span class="value">{{ best ? `${best} 次` : '—' }}</span></div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>秘密由 4 枚颜色珠组成，颜色可以重复。每次提交后，黑色表示位置和颜色都对，白色表示颜色对但位置不对。</p>
          <p>利用反馈排除颜色和位置，在 10 次内猜中。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '使用次数', value: String(attempts) },
        { label: '剩余机会', value: String(Math.max(0, turnsLeft)) },
        { label: '最佳', value: best ? `${best} 次` : '—' },
      ]"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.mm-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.mm-status {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.mm-status > div:first-child {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mm-status strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((22px) * var(--text-scale, 1));
  font-weight: 500;
}

.mm-secret {
  display: flex;
  gap: 5px;
}

.mm-secret.revealed .secret-peg {
  opacity: 0.9;
}

.mm-board {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mm-row {
  display: grid;
  grid-template-columns: 24px 1fr auto;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 4px 7px;
  border: 1px solid transparent;
  border-radius: 7px;
}

.mm-row.active {
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.045);
}

.mm-row-no {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.mm-guess {
  display: flex;
  gap: 5px;
  min-height: 28px;
}

.mm-guess.empty-guess {
  opacity: 0.4;
}

.mm-peg {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid rgba(var(--line-rgb), 0.14);
  border-radius: 50%;
  background: rgba(var(--line-rgb), 0.035);
  color: var(--faint);
  font-family: var(--font-display);
  font-size: calc((10px) * var(--text-scale, 1));
  transition: background 0.16s, border-color 0.16s;
}

.mm-peg.filled {
  border-color: color-mix(in srgb, var(--peg) 55%, transparent);
  background: color-mix(in srgb, var(--peg) 16%, transparent);
  color: var(--text);
}

.mm-peg.secret-peg {
  width: 31px;
  height: 31px;
  border-color: rgba(var(--gold-rgb), 0.32);
  background: rgba(var(--gold-rgb), 0.08);
  color: var(--gold);
}

.mm-peg.empty-peg {
  border-style: dashed;
  background: transparent;
}

.mm-peg.big-peg {
  width: 38px;
  height: 38px;
  font-size: calc((13px) * var(--text-scale, 1));
}

.mm-feedback {
  display: flex;
  gap: 3px;
  min-width: 42px;
  justify-content: flex-end;
}

.fb {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
}

.fb-black {
  background: var(--text);
}

.fb-white {
  border: 1px solid var(--text-soft);
}

.fb-empty {
  border: 1px solid rgba(var(--line-rgb), 0.15);
}

.mm-current {
  margin-top: 3px;
  padding: 13px;
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  background: rgba(var(--accent-rgb), 0.025);
}

.mm-current-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.mm-current-pegs {
  display: flex;
  gap: 7px;
  justify-content: center;
  margin-bottom: 12px;
}

.mm-palette {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 5px;
}

.mm-color {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 7px 3px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: rgba(var(--line-rgb), 0.025);
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.mm-color:hover:not(:disabled) {
  border-color: var(--peg);
  background: color-mix(in srgb, var(--peg) 8%, transparent);
}

.mm-color:disabled {
  opacity: 0.45;
  cursor: default;
}

.mm-color-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--peg);
  box-shadow: 0 0 10px color-mix(in srgb, var(--peg) 35%, transparent);
}

.mm-controls {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
  margin-top: 12px;
}

.mm-legend {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 12px;
  color: var(--muted);
  font-size: calc((9px) * var(--text-scale, 1));
}

.mm-legend span {
  display: flex;
  align-items: center;
  gap: 7px;
}

@media (max-width: 680px) {
  .mm-status {
    align-items: flex-start;
    flex-direction: column;
    gap: 9px;
  }

  .mm-status strong {
    font-size: calc((19px) * var(--text-scale, 1));
  }

  .mm-row {
    grid-template-columns: 20px 1fr auto;
    gap: 5px;
    padding: 3px 5px;
  }

  .mm-peg {
    width: 24px;
    height: 24px;
    font-size: calc((9px) * var(--text-scale, 1));
  }

  .mm-peg.big-peg {
    width: 34px;
    height: 34px;
  }

  .mm-feedback {
    min-width: 31px;
    gap: 2px;
  }

  .fb {
    width: 6px;
    height: 6px;
  }

  .mm-palette {
    gap: 4px;
  }

  .mm-color {
    padding: 6px 2px;
    font-size: calc((8px) * var(--text-scale, 1));
  }

  .mm-controls {
    flex-wrap: wrap;
  }

  .mm-controls .btn {
    flex: 1;
    min-width: 72px;
  }
}
</style>
