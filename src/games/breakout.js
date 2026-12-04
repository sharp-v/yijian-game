export const BREAKOUT_WIDTH = 720
export const BREAKOUT_HEIGHT = 520
export const BREAKOUT_COLS = 8
export const BREAKOUT_ROWS = 5

const ROW_COLORS = ['#e58c78', '#e2b96f', '#b8d68f', '#8fd6c2', '#8fb8d8']
const BRICK_GAP = 6
const BRICK_HEIGHT = 20
const FIELD_LEFT = 40
const FIELD_RIGHT = BREAKOUT_WIDTH - 40

export function createBricks(level = 1) {
  const bricks = []
  const width = (FIELD_RIGHT - FIELD_LEFT - BRICK_GAP * (BREAKOUT_COLS - 1)) / BREAKOUT_COLS
  for (let row = 0; row < BREAKOUT_ROWS; row += 1) {
    for (let col = 0; col < BREAKOUT_COLS; col += 1) {
      bricks.push({
        x: FIELD_LEFT + col * (width + BRICK_GAP),
        y: 62 + row * (BRICK_HEIGHT + BRICK_GAP),
        w: width,
        h: BRICK_HEIGHT,
        row,
        col,
        hp: row < 2 && level > 1 ? 2 : 1,
        color: ROW_COLORS[row % ROW_COLORS.length],
        alive: true,
      })
    }
  }
  return bricks
}

export function createGame(level = 1) {
  return {
    level,
    score: 0,
    lives: 3,
    paddle: { x: BREAKOUT_WIDTH / 2 - 50, y: BREAKOUT_HEIGHT - 38, w: 100, h: 12 },
    ball: { x: BREAKOUT_WIDTH / 2, y: BREAKOUT_HEIGHT - 56, r: 7, vx: 250, vy: -330, stuck: true },
    bricks: createBricks(level),
    state: 'ready',
    message: '',
  }
}

export function launchBall(game) {
  if (game.state === 'ready') {
    game.state = 'playing'
    game.ball.stuck = false
    game.ball.vx = 250 * (Math.random() < 0.5 ? -1 : 1)
    game.ball.vy = -330
    game.message = ''
  }
}

function resetBall(game) {
  game.ball.x = game.paddle.x + game.paddle.w / 2
  game.ball.y = game.paddle.y - 18
  game.ball.vx = 250 * (Math.random() < 0.5 ? -1 : 1)
  game.ball.vy = -330
  game.ball.stuck = true
  game.state = 'ready'
  game.message = '点击或按空格发球'
}

function hitBrick(game, brick) {
  brick.hp -= 1
  game.score += 10 + game.level * 2
  if (brick.hp <= 0) brick.alive = false
}

function ballHitsRect(ball, rect) {
  const closestX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w))
  const closestY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h))
  const dx = ball.x - closestX
  const dy = ball.y - closestY
  return dx * dx + dy * dy <= ball.r * ball.r
}

export function stepGame(game, dt, direction = 0) {
  if (!game || game.state === 'over' || game.state === 'won') return
  const delta = Math.min(dt, 0.033)
  if (direction) {
    game.paddle.x += direction * 560 * delta
    game.paddle.x = Math.max(20, Math.min(BREAKOUT_WIDTH - 20 - game.paddle.w, game.paddle.x))
  }
  if (game.state === 'ready' && game.ball.stuck) {
    game.ball.x = game.paddle.x + game.paddle.w / 2
    game.ball.y = game.paddle.y - 18
    return
  }
  if (game.state !== 'playing') return

  game.ball.x += game.ball.vx * delta
  game.ball.y += game.ball.vy * delta

  if (game.ball.x - game.ball.r < 0) {
    game.ball.x = game.ball.r
    game.ball.vx = Math.abs(game.ball.vx)
  } else if (game.ball.x + game.ball.r > BREAKOUT_WIDTH) {
    game.ball.x = BREAKOUT_WIDTH - game.ball.r
    game.ball.vx = -Math.abs(game.ball.vx)
  }
  if (game.ball.y - game.ball.r < 0) {
    game.ball.y = game.ball.r
    game.ball.vy = Math.abs(game.ball.vy)
  }

  const paddle = game.paddle
  if (
    game.ball.vy > 0
    && game.ball.y + game.ball.r >= paddle.y
    && game.ball.y - game.ball.r <= paddle.y + paddle.h
    && game.ball.x >= paddle.x
    && game.ball.x <= paddle.x + paddle.w
  ) {
    const offset = (game.ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2)
    game.ball.y = paddle.y - game.ball.r
    game.ball.vy = -Math.abs(game.ball.vy) * 1.01
    game.ball.vx = offset * 360
  }

  for (const brick of game.bricks) {
    if (!brick.alive || !ballHitsRect(game.ball, brick)) continue
    hitBrick(game, brick)
    const overlapX = Math.min(game.ball.x + game.ball.r - brick.x, brick.x + brick.w - (game.ball.x - game.ball.r))
    const overlapY = Math.min(game.ball.y + game.ball.r - brick.y, brick.y + brick.h - (game.ball.y - game.ball.r))
    if (overlapX < overlapY) game.ball.vx *= -1
    else game.ball.vy *= -1
    break
  }

  if (!game.bricks.some((brick) => brick.alive)) {
    game.state = 'won'
    game.message = '清空砖块'
    return
  }

  if (game.ball.y - game.ball.r > BREAKOUT_HEIGHT) {
    game.lives -= 1
    if (game.lives <= 0) {
      game.state = 'over'
      game.message = '球掉光了'
    } else {
      resetBall(game)
    }
  }
}

export function nextLevel(game) {
  const level = game.level + 1
  const fresh = createGame(level)
  fresh.score = game.score
  fresh.lives = Math.min(3, game.lives + 1)
  return fresh
}

export function aliveBricks(game) {
  return game.bricks.filter((brick) => brick.alive).length
}

export function brickPercent(game) {
  const total = game.bricks.length || 1
  return aliveBricks(game) / total
}
