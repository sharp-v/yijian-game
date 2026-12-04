export function tapFeedback(pattern = 6) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  if (!window.matchMedia?.('(pointer: coarse)').matches) return
  try {
    navigator.vibrate(pattern)
  } catch {
    /* vibration is optional and may be blocked by the browser */
  }
}
