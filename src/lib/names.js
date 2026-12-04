export function canonicalNames(names = []) {
  const clean = names.map((name) => String(name ?? '').trim() || '玩家')
  const counts = new Map()
  for (const name of clean) counts.set(name, (counts.get(name) || 0) + 1)
  const used = new Map()
  return clean.map((name) => {
    if ((counts.get(name) || 0) <= 1) return name
    const index = (used.get(name) || 0) + 1
    used.set(name, index)
    return `${name}（${index}）`
  })
}

export function opponentNameFor(selfName, opponentName, selfFirst = true) {
  const names = selfFirst ? [selfName, opponentName] : [opponentName, selfName]
  const canonical = canonicalNames(names)
  return selfFirst ? canonical[1] : canonical[0]
}
