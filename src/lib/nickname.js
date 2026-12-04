const STORAGE_KEY = 'yijian.nickname.v1'
const MAX_LENGTH = 12
const MIN_LENGTH = 2

function fallbackName() {
  return `玩家${Math.floor(100 + Math.random() * 900)}`
}

export function normalizeNickname(value) {
  const text = String(value ?? '').trim().slice(0, MAX_LENGTH)
  return text.length >= MIN_LENGTH ? text : ''
}

export function saveNickname(value) {
  const text = normalizeNickname(value)
  if (!text) return ''
  try {
    localStorage.setItem(STORAGE_KEY, text)
  } catch {
    /* noop */
  }
  return text
}

export function loadNickname() {
  try {
    const stored = normalizeNickname(localStorage.getItem(STORAGE_KEY))
    if (stored) return stored
  } catch {
    /* noop */
  }
  const fallback = fallbackName()
  saveNickname(fallback)
  return fallback
}

export { MAX_LENGTH, MIN_LENGTH }
