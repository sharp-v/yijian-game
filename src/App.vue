<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import TitleBar from './components/TitleBar.vue'
import HomeView from './views/HomeView.vue'
import { getGame } from './data/games'

const views = {
  gomoku: defineAsyncComponent(() => import('./views/GomokuView.vue')),
  xiangqi: defineAsyncComponent(() => import('./views/XiangqiView.vue')),
  doudizhu: defineAsyncComponent(() => import('./views/DouDizhuView.vue')),
  mahjong: defineAsyncComponent(() => import('./views/MahjongView.vue')),
  tetris: defineAsyncComponent(() => import('./views/TetrisView.vue')),
  breakout: defineAsyncComponent(() => import('./views/BreakoutView.vue')),
  fifteen: defineAsyncComponent(() => import('./views/FifteenView.vue')),
  connect4: defineAsyncComponent(() => import('./views/Connect4View.vue')),
  reversi: defineAsyncComponent(() => import('./views/ReversiView.vue')),
  space: defineAsyncComponent(() => import('./views/SpaceView.vue')),
  tictactoe: defineAsyncComponent(() => import('./views/TicTacToeView.vue')),
  sudoku: defineAsyncComponent(() => import('./views/SudokuView.vue')),
  whack: defineAsyncComponent(() => import('./views/WhackView.vue')),
  game2048: defineAsyncComponent(() => import('./views/Game2048View.vue')),
  snake: defineAsyncComponent(() => import('./views/SnakeView.vue')),
  memory: defineAsyncComponent(() => import('./views/MemoryView.vue')),
  minesweeper: defineAsyncComponent(() => import('./views/MinesweeperView.vue')),
  battleship: defineAsyncComponent(() => import('./views/BattleshipView.vue')),
  lightsout: defineAsyncComponent(() => import('./views/LightsOutView.vue')),
  mastermind: defineAsyncComponent(() => import('./views/MastermindView.vue')),
  pegsolitaire: defineAsyncComponent(() => import('./views/PegSolitaireView.vue')),
}

function idFromHash() {
  const match = window.location.hash.match(/^#\/([\w-]+)/)
  return match && views[match[1]] ? match[1] : null
}

const activeId = ref(idFromHash())
const activeGame = computed(() => (activeId.value ? getGame(activeId.value) : null))

function readHash() {
  activeId.value = idFromHash()
  syncTitle()
}

function syncTitle() {
  document.title = activeGame.value ? `${activeGame.value.name} · 弈间` : '弈间 · 单机游戏合集'
}

function openGame(id) {
  if (!views[id]) return
  activeId.value = id
  if (window.location.hash !== `#/${id}`) window.location.hash = `#/${id}`
  syncTitle()
  window.scrollTo({ top: 0, behavior: 'instant' })
}

function goHome() {
  activeId.value = null
  if (window.location.hash !== '#/') window.location.hash = '#/'
  syncTitle()
  window.scrollTo({ top: 0, behavior: 'instant' })
}

onMounted(() => {
  readHash()
  window.addEventListener('hashchange', readHash)
})

onBeforeUnmount(() => window.removeEventListener('hashchange', readHash))
</script>

<template>
  <div class="app-shell">
    <TitleBar :game="activeGame" @home="goHome" />

    <Transition name="page" mode="out-in">
      <component
        :is="views[activeId]"
        v-if="activeGame"
        :key="activeId"
        :game="activeGame"
        @back="goHome"
      />
      <HomeView v-else @open="openGame" />
    </Transition>
  </div>
</template>
