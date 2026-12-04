import { reactive } from 'vue'

const STORAGE_KEY = 'yijian.online.options.v1'
export const MOVE_TIME_OPTIONS = [
  { value: 0, label: '不限' },
  { value: 30, label: '30 秒' },
  { value: 60, label: '60 秒' },
  { value: 120, label: '120 秒' },
]
export const GAME_TIME_OPTIONS = [
  { value: 0, label: '不限' },
  { value: 600, label: '10 分钟' },
  { value: 1200, label: '20 分钟' },
  { value: 1800, label: '30 分钟' },
]
export const MAHJONG_VARIANT_IDS = ['tuiduhu', 'sichuan', 'guobiao']

function readOptions() {
  const defaults = { moveSeconds: 0, gameSeconds: 0, allowUndo: true, mahjongVariant: 'tuiduhu' }
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return defaults
    return {
      moveSeconds: MOVE_TIME_OPTIONS.some((item) => item.value === Number(parsed.moveSeconds))
        ? Number(parsed.moveSeconds)
        : 0,
      gameSeconds: GAME_TIME_OPTIONS.some((item) => item.value === Number(parsed.gameSeconds))
        ? Number(parsed.gameSeconds)
        : 0,
      allowUndo: parsed.allowUndo === undefined ? true : Boolean(parsed.allowUndo),
      mahjongVariant: MAHJONG_VARIANT_IDS.includes(parsed.mahjongVariant) ? parsed.mahjongVariant : 'tuiduhu',
    }
  } catch {
    return defaults
  }
}

export const onlineOptions = reactive(readOptions())

export function saveOnlineOptions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...onlineOptions }))
  } catch {
    /* noop */
  }
}

export function normalizeOnlineOptions(value = {}) {
  return {
    moveSeconds: MOVE_TIME_OPTIONS.some((item) => item.value === Number(value.moveSeconds))
      ? Number(value.moveSeconds)
      : 0,
    gameSeconds: GAME_TIME_OPTIONS.some((item) => item.value === Number(value.gameSeconds))
      ? Number(value.gameSeconds)
      : 0,
    allowUndo: value.allowUndo === undefined ? true : Boolean(value.allowUndo),
    mahjongVariant: MAHJONG_VARIANT_IDS.includes(value.mahjongVariant) ? value.mahjongVariant : 'tuiduhu',
  }
}
