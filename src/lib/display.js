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
    if (!parsed || typeof parsed !== 'object') {
      return { uiScale: 100, textScale: 100, allowZoom: false, autoFullscreen: true, gamepad: true }
    }
    return {
      uiScale: clampTo(parsed.uiScale, UI_SCALES, 100),
      textScale: clampTo(parsed.textScale, TEXT_SCALES, 100),
      allowZoom: parsed.allowZoom === true,
      autoFullscreen: parsed.autoFullscreen !== false,
      gamepad: parsed.gamepad !== false,
    }
  } catch {
    return { uiScale: 100, textScale: 100, allowZoom: false, autoFullscreen: true, gamepad: true }
  }
}

export const displayState = reactive(readSettings())

function isCoarsePointer() {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true
}

function applyZoomPolicy() {
  if (typeof document === 'undefined') return
  const allowZoom = displayState.allowZoom
  const root = document.documentElement
  root.dataset.allowZoom = String(allowZoom)
  const viewport = document.querySelector('meta[name="viewport"]')
  if (viewport) {
    viewport.setAttribute(
      'content',
      allowZoom
        ? 'width=device-width, initial-scale=1.0, viewport-fit=cover'
        : 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    )
  }
}

export function applyDisplay() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const ui = clampTo(displayState.uiScale, UI_SCALES, 100)
  const text = clampTo(displayState.textScale, TEXT_SCALES, 100)
  const effectiveUi = isCoarsePointer() ? 100 : ui
  root.style.setProperty('--ui-scale', String(effectiveUi / 100))
  root.style.setProperty('--ui-inverse', String(100 / effectiveUi))
  root.style.setProperty('--text-scale', String(text / 100))
  root.dataset.uiScale = String(effectiveUi)
  root.dataset.textScale = String(text)
  applyZoomPolicy()
}

export function saveDisplay() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        uiScale: displayState.uiScale,
        textScale: displayState.textScale,
        allowZoom: displayState.allowZoom,
        autoFullscreen: displayState.autoFullscreen,
        gamepad: displayState.gamepad,
      }),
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

export function setAllowZoom(value) {
  displayState.allowZoom = Boolean(value)
  applyDisplay()
  saveDisplay()
}

export function setAutoFullscreen(value) {
  displayState.autoFullscreen = Boolean(value)
  saveDisplay()
}

export function setGamepad(value) {
  displayState.gamepad = Boolean(value)
  saveDisplay()
}

export function resetDisplay() {
  displayState.uiScale = 100
  displayState.textScale = 100
  displayState.allowZoom = false
  applyDisplay()
  saveDisplay()
}

export function requestMobileFullscreen() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (!displayState.autoFullscreen) return
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  if (!coarse || standalone || document.fullscreenElement) return
  if (!document.documentElement.requestFullscreen) return
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
    /* iPhone Safari and some embedded browsers do not expose fullscreen. */
  })
}

export function exitMobileFullscreen() {
  if (typeof document === 'undefined' || !document.fullscreenElement) return
  document.exitFullscreen?.().catch(() => {
    /* noop */
  })
}

let gestureGuardInstalled = false

function installGestureGuard() {
  if (gestureGuardInstalled || typeof document === 'undefined') return
  gestureGuardInstalled = true
  const prevent = (event) => {
    if (!displayState.allowZoom) event.preventDefault()
  }
  document.addEventListener('gesturestart', prevent, { passive: false })
  document.addEventListener('gesturechange', prevent, { passive: false })
  document.addEventListener('gestureend', prevent, { passive: false })
  document.addEventListener(
    'touchmove',
    (event) => {
      if (!displayState.allowZoom && event.touches.length > 1) event.preventDefault()
    },
    { passive: false },
  )
}

export function initDisplay() {
  applyDisplay()
  installGestureGuard()
}
