<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TitleBar from './components/TitleBar.vue'
import GameLoading from './components/GameLoading.vue'
import GameLoadError from './components/GameLoadError.vue'
import HomeView from './views/HomeView.vue'
import { getGame } from './data/games'
import { exitMobileFullscreen, requestMobileFullscreen, displayState } from './lib/display'
import { startGamepad } from './lib/gamepad'
import { tapFeedback } from './lib/haptics'
import { localizeGame, localeState } from './lib/i18n'
import { lanPresence } from './lib/lan-presence'

const LanChat = defineAsyncComponent(() => import('./components/LanChat.vue'))

const gameView = (loader) => defineAsyncComponent({
  loader,
  loadingComponent: GameLoading,
  errorComponent: GameLoadError,
  delay: 120,
  timeout: 20000,
  onError(error, retry, fail, attempts) {
    if (attempts < 2) retry()
    else fail()
  },
})

const views = {
  gomoku: gameView(() => import('./views/GomokuView.vue')),
  xiangqi: gameView(() => import('./views/XiangqiView.vue')),
  doudizhu: gameView(() => import('./views/DouDizhuView.vue')),
  mahjong: gameView(() => import('./views/MahjongView.vue')),
  tetris: gameView(() => import('./views/TetrisView.vue')),
  breakout: gameView(() => import('./views/BreakoutView.vue')),
  fifteen: gameView(() => import('./views/FifteenView.vue')),
  connect4: gameView(() => import('./views/Connect4View.vue')),
  reversi: gameView(() => import('./views/ReversiView.vue')),
  space: gameView(() => import('./views/SpaceView.vue')),
  tictactoe: gameView(() => import('./views/TicTacToeView.vue')),
  sudoku: gameView(() => import('./views/SudokuView.vue')),
  whack: gameView(() => import('./views/WhackView.vue')),
  game2048: gameView(() => import('./views/Game2048View.vue')),
  snake: gameView(() => import('./views/SnakeView.vue')),
  memory: gameView(() => import('./views/MemoryView.vue')),
  minesweeper: gameView(() => import('./views/MinesweeperView.vue')),
  battleship: gameView(() => import('./views/BattleshipView.vue')),
  lightsout: gameView(() => import('./views/LightsOutView.vue')),
  mastermind: gameView(() => import('./views/MastermindView.vue')),
  pegsolitaire: gameView(() => import('./views/PegSolitaireView.vue')),
  chess: gameView(() => import('./views/ChessView.vue')),
  checkers: gameView(() => import('./views/CheckersView.vue')),
  solitaire: gameView(() => import('./views/SolitaireView.vue')),
  jigsaw: gameView(() => import('./views/JigsawView.vue')),
  tank: gameView(() => import('./views/TankView.vue')),
  rungun: gameView(() => import('./views/RunGunView.vue')),
  pong: gameView(() => import('./views/PongView.vue')),
}

function idFromHash() {
  const match = window.location.hash.match(/^#\/([\w-]+)/)
  return match && views[match[1]] ? match[1] : null
}

const activeId = ref(idFromHash())
const activeGame = computed(() => (activeId.value ? localizeGame(getGame(activeId.value)) : null))

function readHash() {
  activeId.value = idFromHash()
  syncTitle()
}

function syncTitle() {
  if (activeGame.value) {
    document.title = `${activeGame.value.name} · ${localeState.locale === 'en' ? 'Yijian' : '弈间'}`
  } else {
    document.title = localeState.locale === 'en' ? 'Yijian · Game Hall' : '弈间 · 单机游戏合集'
  }
}

function openGame(id) {
  if (!views[id]) return
  requestMobileFullscreen()
  activeId.value = id
  if (window.location.hash !== `#/${id}`) window.location.hash = `#/${id}`
  syncTitle()
  window.scrollTo({ top: 0, behavior: 'instant' })
}

function goHome() {
  exitMobileFullscreen()
  activeId.value = null
  if (window.location.hash !== '#/') window.location.hash = '#/'
  syncTitle()
  window.scrollTo({ top: 0, behavior: 'instant' })
}

function onPointerTap(event) {
  const target = event.target?.closest?.('button, .game-card, .xq-piece')
  if (target) tapFeedback(6)
}

onMounted(() => {
  readHash()
  window.addEventListener('hashchange', readHash)
  document.addEventListener('pointerup', onPointerTap, { passive: true })
  stopGamepad = startGamepad({
    enabled: () => Boolean(activeId.value) && displayState.gamepad,
  })
})

let stopGamepad = null

watch(() => localeState.locale, syncTitle)

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', readHash)
  document.removeEventListener('pointerup', onPointerTap)
  stopGamepad?.()
})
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

    <LanChat v-if="lanPresence.online" />
  </div>
</template>
