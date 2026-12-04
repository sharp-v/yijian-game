import { reactive } from 'vue'

const STORAGE_KEY = 'yijian.audio.v1'
const SETTINGS_KEY = 'yijian.audio.settings.v1'

function initialEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

function readSettings() {
  const defaults = { sfxVolume: 0.9, musicVolume: 0.45, musicEnabled: true }
  try {
    const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return defaults
    const clamp = (value) => Math.min(1, Math.max(0, Number(value) || 0))
    return {
      sfxVolume: parsed.sfxVolume === undefined ? defaults.sfxVolume : clamp(parsed.sfxVolume),
      musicVolume: parsed.musicVolume === undefined ? defaults.musicVolume : clamp(parsed.musicVolume),
      musicEnabled: parsed.musicEnabled === undefined ? defaults.musicEnabled : Boolean(parsed.musicEnabled),
    }
  } catch {
    return defaults
  }
}

const saved = readSettings()

export const audio = reactive({
  enabled: initialEnabled(),
  sfxVolume: saved.sfxVolume,
  musicVolume: saved.musicVolume,
  musicEnabled: saved.musicEnabled,
  musicPlaying: false,
})

let context = null
let masterGain = null
let sfxGain = null
let musicGain = null
let musicTimer = null
let musicPhrase = 0
let musicArmed = false

function getContext() {
  if (typeof window === 'undefined') return null
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext
    if (!AudioCtor) return null
    context = new AudioCtor()
    masterGain = context.createGain()
    masterGain.gain.value = 1.35
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -20
    compressor.knee.value = 24
    compressor.ratio.value = 5
    compressor.attack.value = 0.003
    compressor.release.value = 0.25
    masterGain.connect(compressor)
    compressor.connect(context.destination)
    sfxGain = context.createGain()
    sfxGain.gain.value = 1
    sfxGain.connect(masterGain)
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

function ensureMusicGain() {
  const ctx = getContext()
  if (!ctx) return null
  if (!musicGain) {
    musicGain = ctx.createGain()
    musicGain.gain.value = audio.musicVolume
    musicGain.connect(masterGain)
  }
  musicGain.gain.setTargetAtTime(audio.musicVolume, ctx.currentTime, 0.08)
  return musicGain
}

function saveSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        sfxVolume: audio.sfxVolume,
        musicVolume: audio.musicVolume,
        musicEnabled: audio.musicEnabled,
      }),
    )
  } catch {
    /* noop */
  }
}

function tone(freq, duration = 0.08, { type = 'sine', gain = 0.045, delay = 0, slide = 0 } = {}) {
  const ctx = getContext()
  if (!ctx) return
  const volume = Math.max(0, Math.min(1, audio.sfxVolume))
  if (volume <= 0) return
  const start = ctx.currentTime + delay
  const oscillator = ctx.createOscillator()
  const envelope = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(freq, start)
  if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + duration)
  const peak = Math.max(0.0002, gain * volume)
  envelope.gain.setValueAtTime(0.0001, start)
  envelope.gain.exponentialRampToValueAtTime(peak, start + 0.012)
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(envelope)
  envelope.connect(sfxGain)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.02)
}

function musicNotes() {
  const phrases = [
    [220, 277.18, 329.63],
    [196, 246.94, 293.66],
    [174.61, 220, 261.63],
    [196, 246.94, 329.63],
  ]
  return phrases[musicPhrase % phrases.length]
}

function playMusicPhrase() {
  if (!audio.enabled || !audio.musicEnabled || audio.musicVolume <= 0) return
  const ctx = getContext()
  const bus = ensureMusicGain()
  if (!ctx || !bus) return
  const now = ctx.currentTime
  const notes = musicNotes()
  musicPhrase += 1
  notes.forEach((freq, index) => {
    const start = now + index * 0.06
    const oscillator = ctx.createOscillator()
    const envelope = ctx.createGain()
    oscillator.type = index === 0 ? 'sine' : 'triangle'
    oscillator.frequency.setValueAtTime(freq, start)
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(index === 0 ? 0.14 : 0.085, start + 1.2)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 5.8)
    oscillator.connect(envelope)
    envelope.connect(bus)
    oscillator.start(start)
    oscillator.stop(start + 6)
  })
}

function startMusic() {
  if (!audio.enabled || !audio.musicEnabled || audio.musicVolume <= 0) {
    stopMusic()
    return
  }
  if (musicTimer) return
  ensureMusicGain()
  playMusicPhrase()
  musicTimer = window.setInterval(playMusicPhrase, 6400)
  audio.musicPlaying = true
}

function stopMusic() {
  if (musicTimer) window.clearInterval(musicTimer)
  musicTimer = null
  audio.musicPlaying = false
}

function armMusicOnGesture() {
  if (musicArmed) return
  musicArmed = true
  const unlock = () => {
    window.removeEventListener('pointerdown', unlock)
    if (audio.musicEnabled) startMusic()
  }
  window.addEventListener('pointerdown', unlock, { once: true })
}

export function toggleAudio() {
  audio.enabled = !audio.enabled
  try {
    localStorage.setItem(STORAGE_KEY, audio.enabled ? 'on' : 'off')
  } catch {
    /* noop */
  }
  if (audio.enabled) {
    sfx('click')
    if (audio.musicEnabled) startMusic()
  } else {
    stopMusic()
  }
}

export function setSfxVolume(value) {
  audio.sfxVolume = Math.min(1, Math.max(0, Number(value) || 0))
  saveSettings()
  if (audio.sfxVolume > 0) sfx('tick')
}

export function setMusicVolume(value) {
  audio.musicVolume = Math.min(1, Math.max(0, Number(value) || 0))
  saveSettings()
  if (audio.musicVolume <= 0) {
    stopMusic()
    return
  }
  if (audio.musicEnabled) startMusic()
  else ensureMusicGain()
}

export function toggleMusic() {
  audio.musicEnabled = !audio.musicEnabled
  saveSettings()
  if (audio.musicEnabled) startMusic()
  else stopMusic()
  if (audio.musicEnabled) sfx('click')
}

export function sfx(name = 'click') {
  if (!audio.enabled) return
  switch (name) {
    case 'place':
      tone(220, 0.09, { type: 'triangle', gain: 0.16, slide: -60 })
      break
    case 'click':
      tone(620, 0.045, { type: 'sine', gain: 0.12 })
      break
    case 'deal':
      tone(320, 0.05, { type: 'triangle', gain: 0.11, delay: 0 })
      tone(420, 0.05, { type: 'triangle', gain: 0.085, delay: 0.05 })
      break
    case 'flip':
      tone(500, 0.05, { type: 'sine', gain: 0.1, slide: 140 })
      break
    case 'capture':
      tone(180, 0.12, { type: 'sawtooth', gain: 0.18, slide: -70 })
      break
    case 'error':
      tone(150, 0.12, { type: 'square', gain: 0.11 })
      break
    case 'win':
      ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, index) =>
        tone(freq, 0.16, { type: 'sine', gain: 0.12, delay: index * 0.09 }),
      )
      break
    case 'lose':
      ;[392, 349.23, 293.66, 220].forEach((freq, index) =>
        tone(freq, 0.18, { type: 'triangle', gain: 0.1, delay: index * 0.1 }),
      )
      break
    case 'tick':
      tone(760, 0.035, { type: 'sine', gain: 0.075 })
      break
    default:
      tone(600, 0.05, { gain: 0.1 })
  }
}

if (typeof window !== 'undefined') armMusicOnGesture()
