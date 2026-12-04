import { computed, reactive } from 'vue'

const STORAGE_KEY = 'yijian.stats.v1'
const MAX_RECENT = 5

function blankStats() {
  return {
    totalPlays: 0,
    totalWins: 0,
    totalLosses: 0,
    totalDraws: 0,
    perGame: {},
    recent: [],
    lastPlayed: null,
  }
}

function load() {
  const defaults = blankStats()
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return defaults
    return {
      ...defaults,
      ...parsed,
      perGame: parsed.perGame && typeof parsed.perGame === 'object' ? parsed.perGame : {},
      recent: Array.isArray(parsed.recent) ? parsed.recent.slice(0, MAX_RECENT) : [],
    }
  } catch {
    return defaults
  }
}

export const stats = reactive(load())

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats))
  } catch {
    /* storage can be unavailable in private contexts */
  }
}

function ensureGame(id) {
  if (!stats.perGame[id]) {
    stats.perGame[id] = { plays: 0, wins: 0, losses: 0, draws: 0, best: null, lastAt: null }
  }
  return stats.perGame[id]
}

export function recordPlay(id) {
  const entry = ensureGame(id)
  stats.totalPlays += 1
  entry.plays += 1
  stats.lastPlayed = id
  stats.recent = [id, ...stats.recent.filter((item) => item !== id)].slice(0, MAX_RECENT)
  persist()
}

export function recordResult(id, outcome, detail = {}) {
  const entry = ensureGame(id)
  if (outcome === 'win') {
    stats.totalWins += 1
    entry.wins += 1
  } else if (outcome === 'loss') {
    stats.totalLosses += 1
    entry.losses += 1
  } else if (outcome === 'draw') {
    stats.totalDraws += 1
    entry.draws += 1
  }
  if (typeof detail.best === 'number') {
    entry.best = entry.best === null ? detail.best : Math.max(entry.best, detail.best)
  }
  entry.lastAt = Date.now()
  persist()
}

export function updateBest(id, best) {
  if (typeof best !== 'number' || !Number.isFinite(best)) return
  const entry = ensureGame(id)
  entry.best = entry.best === null ? best : Math.max(entry.best, best)
  persist()
}

export function resetStats() {
  Object.assign(stats, blankStats())
  persist()
}

export const winRate = computed(() => {
  const decided = stats.totalWins + stats.totalLosses
  return decided === 0 ? 0 : Math.round((stats.totalWins / decided) * 100)
})

export function gameStat(id) {
  return stats.perGame[id] ?? { plays: 0, wins: 0, losses: 0, draws: 0, best: null, lastAt: null }
}
