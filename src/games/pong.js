export const PONG_WIDTH = 960
export const PONG_HEIGHT = 540

const PADDLE_W = 14
const PADDLE_H = 88
const PADDLE_SPEED = 440
const BALL_SIZE = 14
const START_SPEED = 420
const MAX_SPEED = 760
const TARGET_SCORE = 7

function box(x, y, w, h) {
  return { x, y, w, h }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

export function createPongGame({ mode = 'ai', target = TARGET_SCORE } = {}) {
  return {
    width: PONG_WIDTH,
    height: PONG_HEIGHT,
    mode,
    target,
    status: 'ready',
    winner: null,
    score: { left: 0, right: 0 },
    paddle: {
      left: { ...box(28, PONG_HEIGHT / 2 - PADDLE_H / 2, PADDLE_W, PADDLE_H), vy: 0 },
      right: { ...box(PONG_WIDTH - 42, PONG_HEIGHT / 2 - PADDLE_H / 2, PADDLE_W, PADDLE_H), vy: 0 },
    },
    ball: { ...box(PONG_WIDTH / 2 - BALL_SIZE / 2, PONG_HEIGHT / 2 - BALL_SIZE / 2, BALL_SIZE, BALL_SIZE), vx: 0, vy: 0 },
    rally: 0,
    serveTimer: 0.6,
    serveDir: 1,
  }
}

export function startPong(state) {
  if (state.status === 'ready' || state.status === 'over') {
    state.status = 'running'
    serve(state, state.serveDir)
  }
  return state
}

function serve(state, dir) {
  const angle = (Math.random() * 0.7 - 0.35)
  const speed = START_SPEED
  state.ball.x = state.width / 2 - state.ball.w / 2
  state.ball.y = state.height / 2 - state.ball.h / 2
  state.ball.vx = Math.cos(angle) * speed * dir
  state.ball.vy = Math.sin(angle) * speed
  state.rally = 0
  state.serveTimer = 0
}

function resetBall(state, dir) {
  state.ball.x = state.width / 2 - state.ball.w / 2
  state.ball.y = state.height / 2 - state.ball.h / 2
  state.ball.vx = 0
  state.ball.vy = 0
  state.serveTimer = 0.55
  state.serveDir = dir
  state.rally = 0
}

function bounceOffPaddle(state, paddle, side) {
  const ball = state.ball
  const speed = Math.min(MAX_SPEED, START_SPEED + state.rally * 28)
  const relative = clamp((ball.y + ball.h / 2 - (paddle.y + paddle.h / 2)) / (paddle.h / 2), -1, 1)
  const angle = relative * 0.9
  const direction = side === 'left' ? 1 : -1
  ball.vx = Math.cos(angle) * speed * direction
  ball.vy = Math.sin(angle) * speed
  state.rally += 1
  state.ball.x = side === 'left' ? paddle.x + paddle.w + 0.5 : paddle.x - ball.w - 0.5
}

function scorePoint(state, side) {
  state.score[side] += 1
  if (state.score[side] >= state.target) {
    state.status = 'over'
    state.winner = side
    state.ball.vx = 0
    state.ball.vy = 0
    return
  }
  resetBall(state, side === 'left' ? -1 : 1)
}

function movePaddle(state, paddle, dir, dt) {
  const nextY = clamp(paddle.y + dir * PADDLE_SPEED * dt, 0, state.height - paddle.h)
  paddle.y = nextY
}

function aiPaddle(state, dt) {
  const paddle = state.paddle.right
  const ball = state.ball
  if (state.mode !== 'ai' || state.status !== 'running') return
  // Only chase when the ball is coming back; otherwise drift to center.
  const targetY = ball.vx > 0
    ? ball.y + ball.h / 2 - paddle.h / 2 + (ball.y > paddle.y + paddle.h / 2 ? 10 : -10)
    : state.height / 2 - paddle.h / 2
  const diff = targetY - paddle.y
  if (Math.abs(diff) < 6) return
  const speed = 300 + Math.min(110, state.rally * 10)
  paddle.y = clamp(paddle.y + Math.sign(diff) * speed * dt, 0, state.height - paddle.h)
}

/**
 * Advance Pong. input has leftUp/leftDown/rightUp/rightDown booleans.
 */
export function stepPong(state, input = {}, dt = 1 / 60) {
  if (state.status !== 'running') return state
  state.dt = Math.min(0.05, Math.max(0.001, dt))
  const leftDir = (input.leftDown ? 1 : 0) - (input.leftUp ? 1 : 0)
  const rightDir = (input.rightDown ? 1 : 0) - (input.rightUp ? 1 : 0)
  movePaddle(state, state.paddle.left, leftDir, state.dt)
  if (state.mode === 'local') movePaddle(state, state.paddle.right, rightDir, state.dt)
  else aiPaddle(state, state.dt)

  if (state.serveTimer > 0) {
    state.serveTimer = Math.max(0, state.serveTimer - state.dt)
    if (state.serveTimer <= 0) serve(state, state.serveDir)
    return state
  }

  const ball = state.ball
  const prevX = ball.x
  const prevY = ball.y
  ball.x += ball.vx * state.dt
  ball.y += ball.vy * state.dt

  if (ball.y <= 0 && ball.vy < 0) {
    ball.y = 0
    ball.vy = Math.abs(ball.vy)
  } else if (ball.y + ball.h >= state.height && ball.vy > 0) {
    ball.y = state.height - ball.h
    ball.vy = -Math.abs(ball.vy)
  }

  const left = state.paddle.left
  const right = state.paddle.right
  if (ball.vx < 0) {
    const plane = left.x + left.w
    const prevEdge = prevX + ball.w
    if (prevEdge >= plane && ball.x <= plane) {
      const t = prevEdge === ball.x ? 1 : (prevEdge - plane) / (prevEdge - ball.x)
      const centerY = prevY + ball.h / 2 + (ball.y - prevY) * t
      if (centerY >= left.y && centerY <= left.y + left.h) {
        ball.y = clamp(centerY - ball.h / 2, 0, state.height - ball.h)
        bounceOffPaddle(state, left, 'left')
      }
    }
  } else if (ball.vx > 0) {
    const plane = right.x
    const prevEdge = prevX
    if (prevEdge <= plane && ball.x + ball.w >= plane) {
      const t = prevEdge === ball.x + ball.w ? 1 : (plane - prevEdge) / (ball.x + ball.w - prevEdge)
      const centerY = prevY + ball.h / 2 + (ball.y - prevY) * t
      if (centerY >= right.y && centerY <= right.y + right.h) {
        ball.y = clamp(centerY - ball.h / 2, 0, state.height - ball.h)
        bounceOffPaddle(state, right, 'right')
      }
    }
  }

  if (ball.x + ball.w < 0) scorePoint(state, 'right')
  else if (ball.x > state.width) scorePoint(state, 'left')
  return state
}

export function togglePongMode(state) {
  if (state.status !== 'ready') return state
  state.mode = state.mode === 'ai' ? 'local' : 'ai'
  return state
}
