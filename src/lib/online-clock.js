import { computed, onBeforeUnmount, ref } from 'vue'

function format(seconds) {
  const value = Math.max(0, Math.ceil(seconds))
  const minutes = Math.floor(value / 60)
  const rest = value % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export function useOnlineClock({ onTimeout } = {}) {
  const blackRemaining = ref(0)
  const whiteRemaining = ref(0)
  const moveRemaining = ref(0)
  const active = ref(null)
  const running = ref(false)
  const moveSeconds = ref(0)
  const gameSeconds = ref(0)
  let timer = null
  let lastTick = 0
  let fired = false

  const enabled = computed(() => moveSeconds.value > 0 || gameSeconds.value > 0)
  const blackText = computed(() => format(blackRemaining.value))
  const whiteText = computed(() => format(whiteRemaining.value))
  const moveText = computed(() => format(moveRemaining.value))

  function stopTimer() {
    if (timer) clearInterval(timer)
    timer = null
  }

  function tick() {
    if (!running.value || !active.value || fired) return
    const now = Date.now()
    const delta = Math.max(0, (now - lastTick) / 1000)
    lastTick = now
    if (gameSeconds.value > 0) {
      if (active.value === 'black') blackRemaining.value = Math.max(0, blackRemaining.value - delta)
      else whiteRemaining.value = Math.max(0, whiteRemaining.value - delta)
    }
    if (moveSeconds.value > 0) moveRemaining.value = Math.max(0, moveRemaining.value - delta)
    const gameOut = gameSeconds.value > 0 && (active.value === 'black' ? blackRemaining.value : whiteRemaining.value) <= 0
    const moveOut = moveSeconds.value > 0 && moveRemaining.value <= 0
    if (gameOut || moveOut) {
      const loser = active.value
      fired = true
      running.value = false
      stopTimer()
      onTimeout?.(loser)
    }
  }

  function ensureTimer() {
    if (timer || !running.value) return
    lastTick = Date.now()
    timer = setInterval(tick, 250)
  }

  function configure(options = {}) {
    moveSeconds.value = Math.max(0, Number(options.moveSeconds) || 0)
    gameSeconds.value = Math.max(0, Number(options.gameSeconds) || 0)
    reset()
  }

  function reset() {
    stopTimer()
    fired = false
    running.value = false
    active.value = null
    blackRemaining.value = gameSeconds.value
    whiteRemaining.value = gameSeconds.value
    moveRemaining.value = moveSeconds.value
  }

  function start(color = 'black') {
    if (!enabled.value) return
    stopTimer()
    fired = false
    running.value = true
    active.value = color
    moveRemaining.value = moveSeconds.value
    lastTick = Date.now()
    ensureTimer()
  }

  function switchTurn(color) {
    if (!running.value) return
    active.value = color
    moveRemaining.value = moveSeconds.value
    lastTick = Date.now()
    ensureTimer()
  }

  function stop() {
    running.value = false
    stopTimer()
  }

  function snapshot() {
    return {
      black: blackRemaining.value,
      white: whiteRemaining.value,
      move: moveRemaining.value,
      active: active.value,
      running: running.value,
    }
  }

  function restore(state) {
    if (!state || (!enabled.value && !state.running)) return
    blackRemaining.value = Math.max(0, Number(state.black) || 0)
    whiteRemaining.value = Math.max(0, Number(state.white) || 0)
    moveRemaining.value = Math.max(0, Number(state.move) || 0)
    active.value = state.active === 'white' ? 'white' : state.active === 'black' ? 'black' : null
    running.value = Boolean(state.running) && enabled.value
    fired = false
    stopTimer()
    if (running.value) ensureTimer()
  }

  function handleUndo(color) {
    if (!running.value) return
    active.value = color
    moveRemaining.value = moveSeconds.value
    lastTick = Date.now()
    ensureTimer()
  }

  onBeforeUnmount(stop)

  return {
    blackRemaining,
    whiteRemaining,
    moveRemaining,
    active,
    running,
    enabled,
    blackText,
    whiteText,
    moveText,
    configure,
    reset,
    start,
    switchTurn,
    stop,
    snapshot,
    restore,
    handleUndo,
  }
}
