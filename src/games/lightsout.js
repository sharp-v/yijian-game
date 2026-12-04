export const LIGHTS_SIZE = 5

export function solvedLights() {
  return Array.from({ length: LIGHTS_SIZE * LIGHTS_SIZE }, () => false)
}

export function neighbors(index) {
  const row = Math.floor(index / LIGHTS_SIZE)
  const col = index % LIGHTS_SIZE
  const list = [index]
  if (row > 0) list.push(index - LIGHTS_SIZE)
  if (row < LIGHTS_SIZE - 1) list.push(index + LIGHTS_SIZE)
  if (col > 0) list.push(index - 1)
  if (col < LIGHTS_SIZE - 1) list.push(index + 1)
  return list
}

export function toggleAt(lights, index) {
  const next = lights.slice()
  for (const target of neighbors(index)) next[target] = !next[target]
  return next
}

export function isSolved(lights) {
  return lights.every((light) => !light)
}

export function litCount(lights) {
  return lights.filter(Boolean).length
}

export function scrambleLights(random = Math.random, presses = 12) {
  let lights = solvedLights()
  for (let index = 0; index < presses; index += 1) {
    lights = toggleAt(lights, Math.floor(random() * lights.length))
  }
  if (isSolved(lights)) return scrambleLights(random, presses + 2)
  return lights
}
