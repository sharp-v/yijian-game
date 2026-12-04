import { reactive } from 'vue'

const STORAGE_KEY = 'yijian.display.v1'

export const UI_SCALES = [90, 100, 110, 125, 150]
export const TEXT_SCALES = [100, 110, 120, 130, 150]

function clampTo(value, options, fallback) {
  const number = Number(value)
  return options.includes(number) ? number : fallback
}

function readSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return { uiScale: 100, textScale: 100 }
    return {
      uiScale: clampTo(parsed.uiScale, UI_SCALES, 100),
      textScale: clampTo(parsed.textScale, TEXT_SCALES, 100),
    }
  } catch {
    return { uiScale: 100, textScale: 100 }
  }
}

export const displayState = reactive(readSettings())

export function applyDisplay() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const ui = clampTo(displayState.uiScale, UI_SCALES, 100)
  const text = clampTo(displayState.textScale, TEXT_SCALES, 100)
  root.style.setProperty('--ui-scale', String(ui / 100))
  root.style.setProperty('--ui-inverse', String(100 / ui))
  root.style.setProperty('--text-scale', String(text / 100))
  root.dataset.uiScale = String(ui)
  root.dataset.textScale = String(text)
}

export function saveDisplay() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ uiScale: displayState.uiScale, textScale: displayState.textScale }),
    )
  } catch {
    /* noop */
  }
}

export function setUiScale(value) {
  displayState.uiScale = clampTo(value, UI_SCALES, 100)
  applyDisplay()
  saveDisplay()
}

export function setTextScale(value) {
  displayState.textScale = clampTo(value, TEXT_SCALES, 100)
  applyDisplay()
  saveDisplay()
}

export function resetDisplay() {
  displayState.uiScale = 100
  displayState.textScale = 100
  applyDisplay()
  saveDisplay()
}

export function initDisplay() {
  applyDisplay()
}
