const STORAGE_KEY = 'yijian.lan.recent.v1'
const MAX_ROOMS = 6

function storage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function roomKey(room) {
  if (!room) return ''
  if (room.type === 'peer' || room.type === 'p2p') return `${room.type}:${room.roomId || ''}`
  return `join:${room.host || ''}:${room.port || ''}`
}

export function loadRecentRooms() {
  const store = storage()
  if (!store) return []
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((room) => room && roomKey(room) && room.at) : []
  } catch {
    return []
  }
}

export function saveRecentRoom(room) {
  const store = storage()
  const key = roomKey(room)
  if (!store || !key) return loadRecentRooms()
  const remaining = loadRecentRooms().filter((item) => roomKey(item) !== key)
  const next = [{ ...room, at: Date.now() }, ...remaining].slice(0, MAX_ROOMS)
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* localStorage may be disabled */
  }
  return next
}

export function removeRecentRoom(key) {
  const store = storage()
  if (!store) return []
  const next = loadRecentRooms().filter((item) => roomKey(item) !== key)
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* noop */
  }
  return next
}
