export const SNAKE_GRID = 20
export const SNAKE_OBSTACLE_EVERY = 3
export const SNAKE_SPECIAL_EVERY = 4
export const SNAKE_MAX_OBSTACLES = 10
export const SNAKE_BOOST_TICKS = 9

const VECTORS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' }

export function createSnakeState({ grid = SNAKE_GRID, wrap = true, obstacles = true, rng = Math.random } = {}) {
  const mid = Math.floor(grid / 2)
  const state = {
    grid,
    wrap: Boolean(wrap),
    obstaclesEnabled: Boolean(obstacles),
    snake: [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ],
    direction: 'right',
    queue: [],
    score: 0,
    foods: 0,
    food: null,
    special: null,
    obstacles: [],
    boost: 0,
    nextObstacleAt: SNAKE_OBSTACLE_EVERY,
    nextSpecialAt: 2,
    status: 'ready',
    cause: null,
  }
  state.food = randomFreeCell(state, rng)
  return state
}

export function snakeSpeed(state) {
  const base = Math.max(62, 148 - Math.floor(state.foods / 3) * 8)
  if (state.boost > 0) return Math.max(44, base - 40)
  return base
}

export function queueSnakeDirection(state, dir) {
  if (!VECTORS[dir] || state.status === 'over') return state
  const current = state.queue.length ? state.queue[state.queue.length - 1] : state.direction
  if (dir === current || dir === OPPOSITE[current]) return state
  if (state.queue.length >= 2) return state
  return { ...state, queue: [...state.queue, dir] }
}

export function stepSnake(state, rng = Math.random) {
  if (state.status !== 'running') return { state, event: 'idle' }
  const next = {
    ...state,
    snake: state.snake.map((segment) => ({ ...segment })),
    queue: [...state.queue],
    obstacles: state.obstacles.map((cell) => ({ ...cell })),
  }
  if (next.queue.length) next.direction = next.queue.shift()

  const vector = VECTORS[next.direction]
  const head = next.snake[0]
  let x = head.x + vector.x
  let y = head.y + vector.y
  if (x < 0 || y < 0 || x >= next.grid || y >= next.grid) {
    if (!next.wrap) return crash(next, 'wall')
    x = (x + next.grid) % next.grid
    y = (y + next.grid) % next.grid
  }

  if (next.obstacles.some((cell) => cell.x === x && cell.y === y)) return crash(next, 'obstacle')

  const eatsFood = Boolean(next.food && next.food.x === x && next.food.y === y)
  const eatsSpecial = Boolean(next.special && next.special.x === x && next.special.y === y)
  const body = eatsFood || eatsSpecial ? next.snake : next.snake.slice(0, -1)
  if (body.some((segment) => segment.x === x && segment.y === y)) return crash(next, 'self')

  next.snake.unshift({ x, y })
  if (!eatsFood && !eatsSpecial) next.snake.pop()
  if (next.boost > 0) next.boost -= 1

  if (eatsFood) {
    next.score += 10
    next.foods += 1
    next.food = randomFreeCell(next, rng)
    if (next.obstaclesEnabled && next.foods >= next.nextObstacleAt) {
      next.obstacles = spawnObstacle(next, rng)
      next.nextObstacleAt = next.foods + SNAKE_OBSTACLE_EVERY
    }
    if (!next.special && next.foods >= next.nextSpecialAt) {
      next.special = randomFreeCell(next, rng)
    }
    return { state: next, event: 'eat' }
  }

  if (eatsSpecial) {
    next.score += 35
    next.foods += 1
    next.boost = SNAKE_BOOST_TICKS
    next.special = null
    next.nextSpecialAt = next.foods + SNAKE_SPECIAL_EVERY
    return { state: next, event: 'special' }
  }

  return { state: next, event: 'move' }
}

export function spawnObstacle(state, rng = Math.random) {
  if (state.obstacles.length >= SNAKE_MAX_OBSTACLES) return state.obstacles
  const head = state.snake[0]
  const cell = randomFreeCell(state, rng, (candidate) =>
    Math.abs(candidate.x - head.x) + Math.abs(candidate.y - head.y) > 3,
  )
  if (!cell) return state.obstacles
  return [...state.obstacles, cell]
}

function randomFreeCell(state, rng, extraFilter = null) {
  const occupied = new Set([
    ...state.snake.map((segment) => `${segment.x},${segment.y}`),
    ...state.obstacles.map((cell) => `${cell.x},${cell.y}`),
    ...(state.food ? [`${state.food.x},${state.food.y}`] : []),
    ...(state.special ? [`${state.special.x},${state.special.y}`] : []),
  ])
  const cells = []
  for (let y = 0; y < state.grid; y += 1) {
    for (let x = 0; x < state.grid; x += 1) {
      if (occupied.has(`${x},${y}`)) continue
      if (extraFilter && !extraFilter({ x, y })) continue
      cells.push({ x, y })
    }
  }
  if (!cells.length) return null
  return cells[Math.floor(rng() * cells.length)]
}

function crash(state, cause) {
  return {
    state: { ...state, status: 'over', cause },
    event: 'crash',
  }
}
