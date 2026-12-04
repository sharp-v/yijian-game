import { reactive } from 'vue'

const STORAGE_KEY = 'yijian.audio.v1'

function initialEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export const audio = reactive({ enabled: initialEnabled() })

let context = null

function getContext() {
  if (typeof window === 'undefined') return null
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext
    if (!AudioCtor) return null
    context = new AudioCtor()
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

function tone(freq, duration = 0.08, { type = 'sine', gain = 0.045, delay = 0, slide = 0 } = {}) {
  const ctx = getContext()
  if (!ctx) return
  const start = ctx.currentTime + delay
  const oscillator = ctx.createOscillator()
  const envelope = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(freq, start)
  if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + duration)
  envelope.gain.setValueAtTime(0.0001, start)
  envelope.gain.exponentialRampToValueAtTime(gain, start + 0.012)
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(envelope)
  envelope.connect(ctx.destination)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.02)
}

export function toggleAudio() {
  audio.enabled = !audio.enabled
  try {
    localStorage.setItem(STORAGE_KEY, audio.enabled ? 'on' : 'off')
  } catch {
    /* noop */
  }
  if (audio.enabled) sfx('click')
}

export function sfx(name = 'click') {
  if (!audio.enabled) return
  switch (name) {
    case 'place':
      tone(220, 0.09, { type: 'triangle', gain: 0.055, slide: -60 })
      break
    case 'click':
      tone(620, 0.045, { type: 'sine', gain: 0.028 })
      break
    case 'deal':
      tone(320, 0.05, { type: 'triangle', gain: 0.024, delay: 0 })
      tone(420, 0.05, { type: 'triangle', gain: 0.02, delay: 0.05 })
      break
    case 'flip':
      tone(500, 0.05, { type: 'sine', gain: 0.025, slide: 140 })
      break
    case 'capture':
      tone(180, 0.12, { type: 'sawtooth', gain: 0.038, slide: -70 })
      break
    case 'error':
      tone(150, 0.12, { type: 'square', gain: 0.025 })
      break
    case 'win':
      ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, index) =>
        tone(freq, 0.16, { type: 'sine', gain: 0.035, delay: index * 0.09 }),
      )
      break
    case 'lose':
      ;[392, 349.23, 293.66, 220].forEach((freq, index) =>
        tone(freq, 0.18, { type: 'triangle', gain: 0.032, delay: index * 0.1 }),
      )
      break
    case 'tick':
      tone(760, 0.035, { type: 'sine', gain: 0.02 })
      break
    default:
      tone(600, 0.05, { gain: 0.02 })
  }
}
