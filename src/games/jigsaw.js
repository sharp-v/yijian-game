export const JIGSAW_SIZES = [3, 4, 5]

export function createSolvedJigsaw(size = 3) {
  const total = size * size
  return Array.from({ length: total }, (_, index) => index)
}

export function isJigsawSolved(tiles) {
  return tiles.every((value, index) => value === index)
}

export function swapJigsawTiles(tiles, first, second) {
  if (first === second) return tiles
  const next = tiles.slice()
  ;[next[first], next[second]] = [next[second], next[first]]
  return next
}

export function shuffleJigsaw(size = 3, rng = Math.random) {
  const solved = createSolvedJigsaw(size)
  let tiles = solved.slice()
  for (let attempt = 0; attempt < 30; attempt += 1) {
    for (let i = tiles.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1))
      ;[tiles[i], tiles[j]] = [tiles[j], tiles[i]]
    }
    if (!isJigsawSolved(tiles) && jigsawProgress(tiles) <= 0.5) return tiles
  }
  ;[tiles[0], tiles[1]] = [tiles[1], tiles[0]]
  return tiles
}

export function jigsawProgress(tiles) {
  if (!tiles.length) return 0
  const correct = tiles.reduce((total, value, index) => total + (value === index ? 1 : 0), 0)
  return correct / tiles.length
}

export function puzzleTileOffset(value, size) {
  const row = Math.floor(value / size)
  const col = value % size
  return {
    x: size <= 1 ? 0 : (col / (size - 1)) * 100,
    y: size <= 1 ? 0 : (row / (size - 1)) * 100,
  }
}

export const PUZZLE_IMAGE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f4d9a6"/>
      <stop offset="0.45" stop-color="#dfa97c"/>
      <stop offset="1" stop-color="#8e5b56"/>
    </linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6f8b82"/>
      <stop offset="1" stop-color="#223c38"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff6d8"/>
      <stop offset="0.7" stop-color="#f3c983"/>
      <stop offset="1" stop-color="#e3a869"/>
    </radialGradient>
  </defs>
  <rect width="900" height="700" fill="url(#sky)"/>
  <circle cx="690" cy="170" r="92" fill="url(#sun)"/>
  <path d="M0 430 L120 300 L230 390 L360 220 L500 380 L610 270 L760 400 L900 310 L900 700 L0 700 Z" fill="#4e5b52" opacity="0.88"/>
  <path d="M0 510 L150 390 L270 470 L390 340 L530 470 L660 360 L820 490 L900 430 L900 700 L0 700 Z" fill="#344940" opacity="0.92"/>
  <path d="M0 560 L900 560 L900 700 L0 700 Z" fill="url(#water)"/>
  <path d="M80 612 C220 590 320 632 470 610 C600 592 720 622 830 604" fill="none" stroke="#b7cfbd" stroke-width="5" stroke-linecap="round" opacity="0.55"/>
  <path d="M120 650 C260 630 350 660 500 642 C630 626 730 650 820 636" fill="none" stroke="#9bb9a9" stroke-width="3" stroke-linecap="round" opacity="0.45"/>
  <path d="M600 588 L668 588 L652 602 L616 602 Z" fill="#2b332c"/>
  <path d="M634 586 L634 548 L676 578 Z" fill="#d8c7a0"/>
  <path d="M652 588 L652 560" stroke="#2b332c" stroke-width="4"/>
  <g fill="#2a302b" opacity="0.8">
    <path d="M260 180 q10 -12 20 0 q10 -8 16 2 q-18 4 -36 0 Z"/>
    <path d="M320 150 q8 -10 16 0 q8 -7 13 2 q-14 3 -29 -1 Z"/>
    <path d="M400 210 q9 -11 18 0 q9 -7 14 2 q-16 3 -32 0 Z"/>
  </g>
  <g stroke="#21332c" stroke-width="3" fill="none" opacity="0.85">
    <path d="M100 690 q20 -70 46 -105"/>
    <path d="M150 694 q8 -50 26 -86"/>
    <path d="M800 690 q-18 -64 -40 -96"/>
    <path d="M840 694 q-5 -44 -20 -78"/>
  </g>
  <g fill="#d7b66e" opacity="0.9">
    <circle cx="118" cy="580" r="3"/><circle cx="142" cy="598" r="2"/><circle cx="790" cy="576" r="3"/>
    <circle cx="760" cy="596" r="2"/><circle cx="180" cy="620" r="2"/>
  </g>
</svg>
`)}`
