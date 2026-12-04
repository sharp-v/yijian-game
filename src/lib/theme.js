import { reactive } from 'vue'

const STORAGE_KEY = 'yijian.theme.v1'

export const THEMES = [
  {
    id: 'jade',
    name: '墨玉',
    en: 'INK JADE',
    desc: '深青棋室，暖金点缀',
    bg: '#090e0c',
    panel: '#101915',
    accent: '#7fd6ad',
    gold: '#d9b979',
    text: '#e9f0e9',
  },
  {
    id: 'night',
    name: '夜航',
    en: 'MIDNIGHT',
    desc: '深蓝夜色，冷光如星',
    bg: '#070d17',
    panel: '#101a2b',
    accent: '#7db8ff',
    gold: '#d8bd86',
    text: '#e9f0fb',
  },
  {
    id: 'vermilion',
    name: '朱砂',
    en: 'CINNABAR',
    desc: '暖红旧纸，灯下对弈',
    bg: '#130c0a',
    panel: '#1d1210',
    accent: '#e0a46b',
    gold: '#e7c27d',
    text: '#f5e9df',
  },
  {
    id: 'paper',
    name: '宣纸',
    en: 'RICE PAPER',
    desc: '浅米纸色，墨绿清雅',
    bg: '#f4efe4',
    panel: '#fffdf7',
    accent: '#2f7d5c',
    gold: '#9b6a2e',
    text: '#252a22',
  },
]

const themeIds = new Set(THEMES.map((theme) => theme.id))

function readStoredTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return themeIds.has(stored) ? stored : 'jade'
  } catch {
    return 'jade'
  }
}

export const themeState = reactive({
  id: readStoredTheme(),
  open: false,
})

function applyTheme(id) {
  const theme = THEMES.find((item) => item.id === id) || THEMES[0]
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme.id
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme.bg)
  }
}

export function setTheme(id) {
  if (!themeIds.has(id)) return
  themeState.id = id
  applyTheme(id)
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    /* Theme still applies for this session. */
  }
}

export function initTheme() {
  applyTheme(themeState.id)
}

export function openThemePicker() {
  themeState.open = true
}

export function closeThemePicker() {
  themeState.open = false
}
