const BUTTON_KEYS = {
  0: 'Enter',
  1: 'Escape',
  2: ' ',
  3: 'Backspace',
  8: 'Tab',
  9: 'Escape',
  12: 'ArrowUp',
  13: 'ArrowDown',
  14: 'ArrowLeft',
  15: 'ArrowRight',
}

const BUTTON_ACTIONS = {
  0: 'confirm',
  1: 'cancel',
  2: 'action',
  3: 'back',
  8: 'menu',
  9: 'menu',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
}

export function gamepadButtonKey(index) {
  return BUTTON_KEYS[index] ?? null
}

export function gamepadButtonAction(index) {
  return BUTTON_ACTIONS[index] ?? null
}

export function axisDirections(axes = [], threshold = 0.55) {
  const x = Number(axes[0]) || 0
  const y = Number(axes[1]) || 0
  const directions = []
  if (Math.abs(y) >= Math.abs(x)) {
    if (y <= -threshold) directions.push('up')
    else if (y >= threshold) directions.push('down')
  }
  if (Math.abs(x) > Math.abs(y)) {
    if (x <= -threshold) directions.push('left')
    else if (x >= threshold) directions.push('right')
  }
  return directions
}

function shouldIgnoreTarget() {
  if (typeof document === 'undefined') return true
  const tag = document.activeElement?.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select'
}

function dispatchKey(key) {
  if (shouldIgnoreTarget()) return
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  } catch {
    /* noop */
  }
}

/**
 * Poll the Gamepad API and translate the standard mapping into the same
 * keydown events already used by keyboard-enabled games.
 */
export function startGamepad({ enabled = () => true, onState = null } = {}) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return () => {}
  if (typeof navigator.getGamepads !== 'function') return () => {}
  let frame = 0
  let stopped = false
  const pressedButtons = new Map()
  const axisHeld = new Map()

  const tick = () => {
    if (stopped) return
    frame = window.requestAnimationFrame(tick)
    if (!enabled()) return
    const pads = Array.from(navigator.getGamepads?.() ?? []).filter(Boolean)
    if (!pads.length) {
      onState?.(null)
      return
    }
    const pad = pads[0]
    onState?.({ id: pad.id, connected: pad.connected })
    const previous = pressedButtons.get(pad.index) ?? new Set()
    const current = new Set()
    pad.buttons.forEach((button, index) => {
      if (button?.pressed) current.add(index)
    })
    for (const index of current) {
      if (previous.has(index)) continue
      const key = gamepadButtonKey(index)
      if (key) dispatchKey(key)
    }
    pressedButtons.set(pad.index, current)

    const directions = axisDirections(pad.axes)
    const held = axisHeld.get(pad.index) ?? { directions: [], at: 0 }
    const changed = directions.length !== held.directions.length
      || directions.some((direction, index) => held.directions[index] !== direction)
    if (directions.length && (changed || Date.now() - held.at > 150)) {
      dispatchKey({
        up: 'ArrowUp',
        down: 'ArrowDown',
        left: 'ArrowLeft',
        right: 'ArrowRight',
      }[directions[0]])
      axisHeld.set(pad.index, { directions, at: Date.now() })
    } else if (!directions.length) {
      axisHeld.set(pad.index, { directions: [], at: held.at })
    }
  }

  frame = window.requestAnimationFrame(tick)
  return () => {
    stopped = true
    window.cancelAnimationFrame(frame)
  }
}
