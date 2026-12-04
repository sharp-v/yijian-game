import { reactive } from 'vue'

const STORAGE_KEY = 'yijian.favorites.v1'

function readFavorites() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export const favoriteState = reactive({
  ids: readFavorites(),
})

export function isFavorite(id) {
  return favoriteState.ids.includes(id)
}

export function toggleFavorite(id) {
  const index = favoriteState.ids.indexOf(id)
  if (index >= 0) favoriteState.ids.splice(index, 1)
  else favoriteState.ids.unshift(id)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(favoriteState.ids))
  } catch {
    /* noop */
  }
  return isFavorite(id)
}
