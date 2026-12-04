export const MASTERMIND_LENGTH = 4
export const MASTERMIND_TURNS = 10

export const COLORS = [
  { id: 0, name: '朱', color: '#d86f5f' },
  { id: 1, name: '金', color: '#d9b979' },
  { id: 2, name: '青', color: '#7fd6ad' },
  { id: 3, name: '蓝', color: '#7db8ff' },
  { id: 4, name: '紫', color: '#b6a4e0' },
  { id: 5, name: '白', color: '#e9e4d6' },
]

export function createSecret(random = Math.random) {
  return Array.from({ length: MASTERMIND_LENGTH }, () => Math.floor(random() * COLORS.length))
}

export function validGuess(guess) {
  return (
    Array.isArray(guess) &&
    guess.length === MASTERMIND_LENGTH &&
    guess.every((value) => Number.isInteger(value) && value >= 0 && value < COLORS.length)
  )
}

export function scoreGuess(secret, guess) {
  if (!validGuess(secret) || !validGuess(guess)) {
    return { black: 0, white: 0, positions: [] }
  }
  let black = 0
  const secretRest = []
  const guessRest = []
  for (let index = 0; index < MASTERMIND_LENGTH; index += 1) {
    if (secret[index] === guess[index]) {
      black += 1
    } else {
      secretRest.push(secret[index])
      guessRest.push(guess[index])
    }
  }
  let white = 0
  const counts = new Map()
  for (const color of secretRest) counts.set(color, (counts.get(color) || 0) + 1)
  for (const color of guessRest) {
    const left = counts.get(color) || 0
    if (left > 0) {
      white += 1
      counts.set(color, left - 1)
    }
  }
  const positions = Array.from({ length: MASTERMIND_LENGTH }, (_, index) => {
    if (secret[index] === guess[index]) return 'black'
    return null
  })
  return { black, white, positions }
}

export function colorOf(id) {
  return COLORS.find((color) => color.id === id) || COLORS[0]
}

export function guessKey(guess) {
  return guess.join('')
}
