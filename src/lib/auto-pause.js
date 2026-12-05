import { onBeforeUnmount, onMounted } from 'vue'

/**
 * Pause a running game when the page is hidden or the window loses focus.
 * `shouldPause` and `pause` are called at the moment the user leaves.
 */
export function useAutoPause(shouldPause, pause) {
  const pauseIfNeeded = () => {
    try {
      if (shouldPause()) pause()
    } catch {
      /* noop */
    }
  }
  const onVisibility = () => {
    if (document.hidden) pauseIfNeeded()
  }
  const onBlur = () => pauseIfNeeded()

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('blur', onBlur)
  })
}
