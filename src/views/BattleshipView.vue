<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GameShell from '../components/GameShell.vue'
import GameResult from '../components/GameResult.vue'
import {
  BOARD_SIZE,
  FLEET,
  allSunk,
  createFleet,
  fireAt,
  randomShot,
  remainingShips,
  shotCount,
} from '../games/battleship'
import { recordPlay, recordResult } from '../lib/stats'
import { sfx } from '../lib/audio'

const props = defineProps({
  game: { type: Object, required: true },
})

defineEmits(['back'])

const phase = ref('place')
const playerFleet = ref(createFleet())
const enemyFleet = ref(createFleet())
const busy = ref(false)
const resultRecorded = ref(false)
const result = ref({ show: false, tone: 'win', title: '', subtitle: '' })
const lastEvent = ref('先在左侧海图布阵，再开始开火')
let aiTimer = null
let disposed = false
let aiQueue = []

const cells = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => ({
  row: Math.floor(index / BOARD_SIZE),
  col: index % BOARD_SIZE,
}))
const playerShots = computed(() => shotCount(playerFleet.value))
const enemyShots = computed(() => shotCount(enemyFleet.value))
const playerShipsLeft = computed(() => remainingShips(playerFleet.value))
const enemyShipsLeft = computed(() => remainingShips(enemyFleet.value))
const statusText = computed(() => {
  if (phase.value === 'over') return '海战结束'
  if (phase.value === 'place') return '布阵阶段'
  if (busy.value) return '对方正在还击…'
  return '轮到你开火'
})

function stopAI() {
  if (aiTimer) clearTimeout(aiTimer)
  aiTimer = null
  busy.value = false
}

function newGame() {
  stopAI()
  playerFleet.value = createFleet()
  enemyFleet.value = createFleet()
  phase.value = 'place'
  resultRecorded.value = false
  result.value = { show: false, tone: 'win', title: '', subtitle: '' }
  aiQueue = []
  lastEvent.value = '先在左侧海图布阵，再开始开火'
  recordPlay('battleship')
}

function reroll() {
  if (phase.value === 'battle' || busy.value) return
  playerFleet.value = createFleet()
  lastEvent.value = '已重新随机布阵'
  sfx('flip')
}

function startBattle() {
  if (phase.value !== 'place') return
  enemyFleet.value = createFleet()
  phase.value = 'battle'
  busy.value = false
  resultRecorded.value = false
  aiQueue = []
  lastEvent.value = '海战开始，点击右侧敌舰海图开火'
  sfx('deal')
}

function finish(winner) {
  if (resultRecorded.value) return
  resultRecorded.value = true
  phase.value = 'over'
  busy.value = false
  const won = winner === 'player'
  recordResult('battleship', won ? 'win' : 'loss')
  result.value = {
    show: true,
    tone: won ? 'win' : 'loss',
    title: won ? '全部击沉' : '舰队失守',
    subtitle: won ? `用了 ${playerShots.value} 发炮弹，击沉对方全部战舰` : '对方先击沉了你的全部战舰',
  }
  sfx(won ? 'win' : 'lose')
}

function addAiNeighbors(row, col) {
  const candidates = [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ]
  for (const item of candidates) {
    if (item.row < 0 || item.row >= BOARD_SIZE || item.col < 0 || item.col >= BOARD_SIZE) continue
    if (playerFleet.value.shots[item.row][item.col] !== null) continue
    if (!aiQueue.some((queued) => queued.row === item.row && queued.col === item.col)) aiQueue.push(item)
  }
}

function aiTurn() {
  if (disposed || phase.value !== 'battle') return
  let target = null
  while (aiQueue.length && !target) {
    const next = aiQueue.shift()
    if (playerFleet.value.shots[next.row][next.col] === null) target = next
  }
  if (!target) target = randomShot(playerFleet.value)
  if (!target) {
    busy.value = false
    return
  }
  const shot = fireAt(playerFleet.value, target.row, target.col)
  if (!shot.ok) {
    busy.value = false
    return
  }
  if (shot.hit) {
    lastEvent.value = `对方命中了你的${shot.shipName}`
    addAiNeighbors(target.row, target.col)
    if (shot.sunk) {
      aiQueue = []
      lastEvent.value = `你的${shot.shipName}被击沉了`
    }
    sfx(shot.sunk ? 'capture' : 'place')
  } else {
    lastEvent.value = '对方打空了'
    sfx('tick')
  }
  if (shot.win) {
    finish('enemy')
    return
  }
  busy.value = false
}

function playerFire(row, col) {
  if (phase.value !== 'battle' || busy.value || resultRecorded.value) return
  if (enemyFleet.value.shots[row][col] !== null) return
  const shot = fireAt(enemyFleet.value, row, col)
  if (!shot.ok) return
  sfx(shot.hit ? (shot.sunk ? 'capture' : 'place') : 'tick')
  lastEvent.value = shot.hit
    ? `命中${shot.shipName}${shot.sunk ? '，整艘击沉' : ''}`
    : '这一发打空了'
  if (shot.win) {
    finish('player')
    return
  }
  busy.value = true
  aiTimer = window.setTimeout(aiTurn, 560)
}

function cellState(side, row, col) {
  const fleet = side === 'player' ? playerFleet.value : enemyFleet.value
  const shot = fleet.shots[row][col]
  const ship = fleet.board[row][col]
  return {
    shot,
    ship,
    visibleShip: side === 'player' ? Boolean(ship) : false,
    sunk: side === 'player' ? Boolean(ship) && fleet.ships.find((item) => item.id === ship)?.sunk : false,
  }
}

function cellLabel(side, row, col) {
  const state = cellState(side, row, col)
  const base = `${side === 'player' ? '我方' : '敌方'}海图 ${row + 1} 行 ${col + 1} 列`
  if (state.shot === 'hit') return `${base}，命中`
  if (state.shot === 'miss') return `${base}，未命中`
  if (state.visibleShip) return `${base}，有舰船`
  return `${base}，未探索`
}

function shipState(ship) {
  if (ship.sunk) return '已击沉'
  if (ship.hits > 0) return `中弹 ${ship.hits}/${ship.size}`
  return '完好'
}

onMounted(() => {
  newGame()
})

onBeforeUnmount(() => {
  disposed = true
  stopAI()
})
</script>

<template>
  <GameShell :game="props.game" @back="$emit('back')">
    <template #actions>
      <button v-if="phase === 'place'" class="btn btn-sm" type="button" @click="reroll">随机布阵</button>
      <button v-if="phase === 'place'" class="btn btn-sm btn-primary" type="button" @click="startBattle">开始海战</button>
      <button v-else class="btn btn-sm" type="button" @click="newGame">重新开局</button>
    </template>

    <div class="play-layout">
      <section class="play-main bs-main">
        <div class="bs-status">
          <div>
            <span class="bs-eyebrow"><i :class="{ live: phase === 'battle' }"></i>{{ statusText }}</span>
            <strong>{{ lastEvent }}</strong>
          </div>
          <div class="bs-turn">
            <span>你的炮弹 <b>{{ playerShots }}</b></span>
            <span>对方炮弹 <b>{{ enemyShots }}</b></span>
          </div>
        </div>

        <div class="bs-boards">
          <div class="bs-board-wrap">
            <div class="bs-board-head">
              <div>
                <span class="bs-board-kicker">YOUR WATERS</span>
                <strong>我方海图</strong>
              </div>
              <span class="bs-board-count">{{ playerShipsLeft }} 艘剩余</span>
            </div>
            <div class="bs-grid own" role="grid" aria-label="我方海图">
              <button
                v-for="cell in cells"
                :key="`own-${cell.row}-${cell.col}`"
                class="bs-cell"
                :class="{
                  ship: cellState('player', cell.row, cell.col).visibleShip,
                  sunk: cellState('player', cell.row, cell.col).sunk,
                  hit: cellState('player', cell.row, cell.col).shot === 'hit',
                  miss: cellState('player', cell.row, cell.col).shot === 'miss',
                }"
                type="button"
                :aria-label="cellLabel('player', cell.row, cell.col)"
                @click="lastEvent = '这是我方海图，点击右侧敌舰海图开火'"
              >
                <span v-if="cellState('player', cell.row, cell.col).shot === 'hit'" class="bs-mark hit-mark">×</span>
                <span v-else-if="cellState('player', cell.row, cell.col).shot === 'miss'" class="bs-mark miss-mark"></span>
              </button>
            </div>
          </div>

          <div class="bs-board-wrap">
            <div class="bs-board-head">
              <div>
                <span class="bs-board-kicker">ENEMY WATERS</span>
                <strong>敌方海图</strong>
              </div>
              <span class="bs-board-count">{{ enemyShipsLeft }} 艘剩余</span>
            </div>
            <div class="bs-grid enemy" role="grid" aria-label="敌方海图">
              <button
                v-for="cell in cells"
                :key="`enemy-${cell.row}-${cell.col}`"
                class="bs-cell"
                :class="{
                  hit: cellState('enemy', cell.row, cell.col).shot === 'hit',
                  miss: cellState('enemy', cell.row, cell.col).shot === 'miss',
                  targeted: phase === 'battle' && cellState('enemy', cell.row, cell.col).shot === null,
                }"
                type="button"
                :disabled="phase !== 'battle' || busy || cellState('enemy', cell.row, cell.col).shot !== null"
                :aria-label="cellLabel('enemy', cell.row, cell.col)"
                @click="playerFire(cell.row, cell.col)"
              >
                <span v-if="cellState('enemy', cell.row, cell.col).shot === 'hit'" class="bs-mark hit-mark">×</span>
                <span v-else-if="cellState('enemy', cell.row, cell.col).shot === 'miss'" class="bs-mark miss-mark"></span>
                <span v-else class="bs-reticle"></span>
              </button>
            </div>
          </div>
        </div>

        <div class="bs-legend">
          <span><i class="dot hit-dot"></i>命中</span>
          <span><i class="dot miss-dot"></i>未命中</span>
          <span><i class="dot ship-dot"></i>我方舰船</span>
          <span>点击敌方海图开火</span>
        </div>
      </section>

      <aside class="play-side">
        <div class="side-card">
          <div class="side-card-title"><span>舰队</span><span>FLEET</span></div>
          <div v-for="ship in playerFleet.ships" :key="ship.id" class="bs-ship-row">
            <span>{{ ship.name }}</span>
            <i class="bs-ship-pips">
              <b v-for="n in ship.size" :key="n" :class="{ down: n <= ship.hits }"></b>
            </i>
            <em :class="{ down: ship.sunk }">{{ shipState(ship) }}</em>
          </div>
        </div>

        <div class="side-card tip-card">
          <div class="side-card-title"><span>玩法</span><span>HOW TO</span></div>
          <p>五艘战舰已经随机布好。点击「开始海战」，再点击右侧敌舰海图开火。</p>
          <p>命中会露出红色标记；击沉整艘战舰后，海图上会留下痕迹。先清空对方舰队的一方获胜。</p>
        </div>
      </aside>
    </div>

    <GameResult
      :show="result.show"
      :tone="result.tone"
      :title="result.title"
      :subtitle="result.subtitle"
      :lines="[
        { label: '你的炮弹', value: String(playerShots) },
        { label: '对方炮弹', value: String(enemyShots) },
        { label: '击沉', value: `${FLEET.length - enemyShipsLeft}/${FLEET.length}` },
      ]"
      @restart="newGame"
      @home="$emit('back')"
    />
  </GameShell>
</template>

<style scoped>
.bs-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.bs-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.bs-status > div:first-child {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.bs-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--jade);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.bs-eyebrow i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--gold);
}

.bs-eyebrow i.live {
  background: var(--jade);
  box-shadow: 0 0 9px var(--jade);
}

.bs-status strong {
  color: var(--text);
  font-family: var(--font-display);
  font-size: calc((20px) * var(--text-scale, 1));
  font-weight: 500;
}

.bs-turn {
  display: flex;
  gap: 14px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  white-space: nowrap;
}

.bs-turn b {
  color: var(--gold);
  font-weight: 400;
}

.bs-boards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.bs-board-wrap {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(var(--accent-rgb), 0.018);
}

.bs-board-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 9px;
}

.bs-board-head > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bs-board-kicker {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  letter-spacing: 0.12em;
}

.bs-board-head strong {
  color: var(--text-soft);
  font-size: calc((12px) * var(--text-scale, 1));
  font-weight: 500;
}

.bs-board-count {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.bs-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 2px;
  width: 100%;
  aspect-ratio: 1;
  padding: 4px;
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: 7px;
  background:
    linear-gradient(rgba(var(--accent-rgb), 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(var(--accent-rgb), 0.06) 1px, transparent 1px),
    rgba(4, 15, 19, 0.4);
  background-size: 10% 10%;
}

.bs-cell {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  padding: 0;
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-radius: 2px;
  background: rgba(var(--accent-rgb), 0.025);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.bs-cell:hover:not(:disabled) {
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.13);
}

.bs-grid.own .bs-cell {
  cursor: default;
}

.bs-grid.own .bs-cell.ship {
  background: rgba(var(--gold-rgb), 0.2);
  border-color: rgba(var(--gold-rgb), 0.36);
}

.bs-grid.own .bs-cell.sunk {
  background: rgba(217, 113, 100, 0.28);
  border-color: rgba(217, 113, 100, 0.48);
}

.bs-cell.hit {
  background: rgba(217, 113, 100, 0.25);
  border-color: rgba(217, 113, 100, 0.45);
}

.bs-cell.miss {
  background: rgba(var(--accent-rgb), 0.03);
}

.bs-cell.targeted:hover {
  background: rgba(var(--accent-rgb), 0.16);
}

.bs-cell:disabled {
  cursor: default;
  opacity: 1;
}

.bs-mark {
  display: grid;
  place-items: center;
  width: 72%;
  height: 72%;
  border-radius: 50%;
}

.hit-mark {
  color: #e29b90;
  font-family: var(--font-mono);
  font-size: calc((clamp(11px, 1.4vw, 18px)) * var(--text-scale, 1));
  font-weight: 600;
  line-height: 1;
}

.miss-mark {
  width: 28%;
  height: 28%;
  background: var(--faint);
  opacity: 0.55;
}

.bs-reticle {
  width: 22%;
  height: 22%;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: 50%;
  opacity: 0;
}

.bs-cell:hover .bs-reticle {
  opacity: 1;
}

.bs-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.bs-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.hit-dot {
  background: #d97164;
}

.miss-dot {
  background: var(--faint);
}

.ship-dot {
  background: var(--gold);
}

.bs-ship-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 8px;
  padding: 7px 0;
  border-top: 1px solid var(--line);
  color: var(--text-soft);
  font-size: calc((10px) * var(--text-scale, 1));
}

.bs-ship-row:first-of-type {
  border-top: 0;
}

.bs-ship-pips {
  display: flex;
  gap: 2px;
}

.bs-ship-pips b {
  width: 6px;
  height: 6px;
  border-radius: 1px;
  background: var(--gold);
  opacity: 0.75;
}

.bs-ship-pips b.down {
  background: var(--red);
  opacity: 0.4;
}

.bs-ship-row em {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  font-style: normal;
}

.bs-ship-row em.down {
  color: var(--red);
}

@media (max-width: 840px) {
  .bs-boards {
    gap: 9px;
  }

  .bs-board-wrap {
    padding: 8px;
  }

  .bs-board-kicker {
    display: none;
  }

  .bs-board-head strong {
    font-size: calc((11px) * var(--text-scale, 1));
  }

  .bs-board-count {
    font-size: calc((7px) * var(--text-scale, 1));
  }

  .bs-grid {
    gap: 1px;
    padding: 3px;
  }
}

@media (max-width: 680px) {
  .bs-status {
    align-items: flex-start;
    flex-direction: column;
    gap: 7px;
  }

  .bs-status strong {
    font-size: calc((17px) * var(--text-scale, 1));
  }

  .bs-turn {
    gap: 12px;
  }

  .bs-boards {
    grid-template-columns: 1fr;
    gap: 11px;
  }

  .bs-grid {
    gap: 2px;
    padding: 4px;
  }

  .bs-board-wrap {
    padding: 9px;
  }

  .bs-board-kicker {
    display: inline;
  }
}
</style>
